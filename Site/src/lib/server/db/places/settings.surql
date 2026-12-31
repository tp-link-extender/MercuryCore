SELECT
	fn::currentContent($this.description) AS description,
	<string>record::id(id) AS id,
	serverPing,
	iconVersion,
	thumbnailVersion,
	(SELECT in.username AS username FROM $parent<-playing WHERE active AND joined IS NOT NONE) AS players,
	maxPlayers,
	name,
	clientVersion,
	gearsEnabled,
	mobileEnabled,
	joinsDisabled ?? false AS joinsDisabled,
	privateServer,
	privateTicket
FROM $place WHERE !deleted;
