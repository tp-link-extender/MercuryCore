SELECT
	<string>record::id(id) AS id,
	name,
	fn::currentContent($this.description) AS description,
	serverPing,
	iconVersion,
	thumbnailVersion,
	featured,
	joinsDisabled ?? false AS joinsDisabled,
	privateServer,
	privateTicket,
	clientVersion,
	gearsEnabled,
	mobileEnabled,
	created,
	updated,
	maxPlayers,
	(SELECT in.username AS username FROM $parent<-playing WHERE active AND joined IS NOT NONE) AS players,

	count(SELECT 1 FROM $parent<-likes) AS likeCount,
	count(SELECT 1 FROM $parent<-dislikes) AS dislikeCount,
	$user IN (SELECT * FROM $parent<-likes).in AS likes,
	$user IN (SELECT * FROM $parent<-dislikes).in AS dislikes
FROM $place WHERE !deleted;
