SELECT
	fn::currentContent($this.description) AS description,
	record::id(id) AS id,
	maxPlayers,
	name,
	clientVersion,
	privateServer,
	privateTicket
FROM $place WHERE !deleted;
