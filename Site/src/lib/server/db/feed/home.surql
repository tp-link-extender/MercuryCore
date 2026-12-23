# Only what the place card shows
SELECT
	record::id(id) AS id,
	iconVersion,
	name,
	count(
		SELECT 1 FROM $parent<-playing WHERE claimed IS NOT NONE AND created > time::now() - 1d AND ping > time::now() - 35s
	) AS playerCount,
	count(<-likes) AS likeCount,
	count(<-dislikes) AS dislikeCount
FROM place WHERE !privateServer AND !deleted
LIMIT 50;

# Friends
SELECT status, username, !!(<-moderation[WHERE active = true]) AS moderated
FROM array::distinct(array::concat($user->friends->user, $user<-friends<-user))
WHERE $includeModerated OR !(<-moderation[WHERE active = true])
LIMIT 200;

# Feed
SELECT
	record::id(id) AS id,
	author,
	created,
	# count(
	# 	SELECT 1
	# 	FROM comment WHERE type = ["status", record::id($parent.id)]
	# )
	0 AS replies,
	visibility,
	fn::currentContent($this.content) AS currentContent
FROM comment WHERE type = ["status"]
ORDER BY pinned DESC, created DESC
LIMIT 40;
