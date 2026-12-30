# A join is recorded only once the game server has accepted the ticket.
{
	LET $past = SELECT place, joined FROM playHistory WHERE user = $user AND joined IS NOT NONE;
	LET $current = SELECT out AS place, joined FROM $user->playing WHERE joined IS NOT NONE;
	LET $recent = SELECT place, time::max(joined) AS lastPlayed
		FROM array::concat($past, $current)
		GROUP BY place;
	RETURN SELECT
		record::id(place) AS id,
		place.name AS name,
		place.iconVersion AS iconVersion,
		place.clientVersion AS clientVersion,
		place.mobileEnabled AS mobileEnabled,
		lastPlayed
	FROM $recent
	WHERE place.deleted = false AND place.privateServer = false
	ORDER BY lastPlayed DESC, id DESC LIMIT 10;
};

{
	LET $friends = array::distinct(array::concat($user->friends->user, $user<-friends<-user));
	LET $visible = SELECT VALUE id FROM $friends
		WHERE fn::userVisible(id, $includeModerated);
	LET $now = time::now();
	LET $preview = SELECT id, username,
		type::record("profileNote", record::id(id)).expires > $now AS hasNote
		FROM $visible ORDER BY hasNote DESC, username LIMIT 10;
	RETURN {
		friendCount: count($visible),
		friends: (SELECT status, username, !!(<-moderation[WHERE active = true]) AS moderated,
			(SELECT text, song, expires FROM type::record("profileNote", record::id($parent.id))
				WHERE expires > $now)[0] AS note
			FROM $preview.id)
	};
};

IF $forum {
	LET $threads = SELECT VALUE id FROM (
		SELECT id, created FROM comment
		WHERE type[0] = "forum" AND array::len(type) = 2 AND visibility = "Visible"
			AND fn::authorVisible(id)
			AND record::exists(type::record("forumCategory", type[1]))
		ORDER BY created DESC, id DESC LIMIT 4
	);
	RETURN SELECT
		record::id(id) AS id, author, fn::currentContent(content) AS currentContent,
		type::record("forumCategory", type[1]).name AS category,
		count(<-commentLink<-comment[WHERE visibility = "Visible" AND fn::authorVisible(id)]) AS replies
	FROM $threads;
} ELSE { [] };
