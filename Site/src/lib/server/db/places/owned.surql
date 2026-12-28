SELECT
	record::id(id) AS id,
	privateServer,
	name,
	count(
		SELECT 1 FROM $parent<-playing WHERE active
	) AS playerCount,
	count(<-likes) AS likeCount,
	count(<-dislikes) AS dislikeCount
FROM place WHERE id IN $ids AND !deleted AND (!privateServer OR $isOwnProfile);
