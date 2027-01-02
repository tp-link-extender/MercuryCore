SELECT
	record::id(id) AS id,
	created,
	clientVersion,
	mobileEnabled,
	privateServer,
	name,
	count(
		SELECT 1 FROM $parent<-playing WHERE active AND joined IS NOT NONE
	) AS playerCount,
	count(<-likes) AS likeCount,
	count(<-dislikes) AS dislikeCount
FROM place WHERE id IN $ids AND !deleted AND (!privateServer OR $isOwnProfile)
ORDER BY created DESC, id DESC;
