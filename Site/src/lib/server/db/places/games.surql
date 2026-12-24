SELECT
	record::id(id) AS id,
	iconVersion,
	name,
	serverPing,
	clientVersion,
	count(
		SELECT 1 FROM $parent<-playing WHERE active
	) AS playerCount,
	count(<-likes) AS likeCount,
	count(<-dislikes) AS dislikeCount
FROM place WHERE !deleted AND (!privateServer OR id IN $owned)
ORDER BY playerCount DESC, serverPing DESC
LIMIT 50 START ($page - 1) * 50;

fn::clampPages(
	count(SELECT 1 FROM place WHERE !deleted AND (!privateServer OR id IN $owned)),
	50
);

