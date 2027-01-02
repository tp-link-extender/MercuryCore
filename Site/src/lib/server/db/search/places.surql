# Only what the place card shows
SELECT
	record::id(id) AS id,
	iconVersion,
	name,
	count(
		SELECT 1 FROM $parent<-playing WHERE active AND joined IS NOT NONE
	) AS playerCount,
	count(<-likes) AS likeCount,
	count(<-dislikes) AS dislikeCount
FROM place
WHERE fn::search(name, $query) AND fn::filterGames($this)
LIMIT 100;
