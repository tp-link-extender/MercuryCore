BEGIN TRANSACTION;
# Rank before filtering so switching platform or viewer never resets a tie.
LET $previous = (SELECT VALUE positions FROM ONLY gameRanking:current) ?? {};
LET $unranked = object::len($previous);
LET $ranked = (
	SELECT id, name, clientVersion, playerCount, featured, privateServer, created, mobileEnabled,
		$previous[<string>id] ?? $unranked AS prior,
		IF likeCount + dislikeCount > 0 { 100.0f * likeCount / (likeCount + dislikeCount) } ELSE { NULL } AS rating
	OMIT prior, created
	FROM (
		SELECT record::id(id) AS id, name, clientVersion, created, privateServer, mobileEnabled,
			(featured AND !privateServer) AS featured,
			count(SELECT 1 FROM $parent<-playing WHERE active AND joined IS NOT NONE) AS playerCount,
			count(<-likes) AS likeCount, count(<-dislikes) AS dislikeCount
		FROM place WHERE !deleted
	)
	ORDER BY playerCount DESC, rating DESC, prior ASC, created ASC, id ASC
);
LET $positions = object::from_entries($ranked.map(|$game, $index| [<string>$game.id, $index]));
IF $positions != $previous {
	UPSERT gameRanking:current SET positions = $positions RETURN NONE;
};
LET $visible = $ranked[WHERE (!privateServer OR id IN $owned)
	AND ($version IS NULL OR clientVersion = $version)
	AND (!$mobileOnly OR (clientVersion = 2016 AND mobileEnabled != false))];
RETURN {
	featured: IF $offset = 0 {
		SELECT * OMIT privateServer, featured, mobileEnabled FROM $visible WHERE featured
	} ELSE { [] },
	places: (SELECT * OMIT privateServer, featured, mobileEnabled FROM $visible LIMIT $limit START $offset),
	total: array::len($visible)
};
COMMIT TRANSACTION;
