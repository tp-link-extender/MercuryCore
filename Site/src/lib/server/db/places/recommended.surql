# Give preference to other public games for the same client, then to busier games.
SELECT id, name, clientVersion, playerCount,
	IF likes + dislikes > 0 { 100.0f * likes / (likes + dislikes) } ELSE { NULL } AS rating,
	clientVersion = $place.clientVersion AS sameVersion
OMIT sameVersion
FROM (
	SELECT record::id(id) AS id, name, clientVersion, count(<-likes) AS likes, count(<-dislikes) AS dislikes,
		count(SELECT 1 FROM $parent<-playing WHERE active AND joined IS NOT NONE) AS playerCount
	FROM place WHERE !deleted AND !privateServer AND id != $place
)
ORDER BY sameVersion DESC, playerCount DESC, rating DESC, id ASC LIMIT 12;
