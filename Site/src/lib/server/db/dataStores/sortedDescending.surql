BEGIN TRANSACTION;
LET $place = type::record("place", $store[0]);
RETURN IF $launch = NONE OR (SELECT VALUE storeLaunch FROM ONLY $place WHERE !deleted) != $launch {
	RETURN { error: "Inactive launch" };
} ELSE {
	RETURN SELECT id[4] AS Target, score AS Value FROM dataStoreEntry
	WHERE board = $board AND score >= $minimum AND score <= $maximum
		AND ($cursor = NULL OR score < $cursor OR (score = $cursor AND id[4] > $after))
	ORDER BY Value DESC, Target ASC LIMIT $limit;
};
COMMIT TRANSACTION;
