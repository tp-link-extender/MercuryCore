SELECT
	record::id(id) AS id,
	name,
	fn::currentContent($this.description) AS description,
	serverPing,
	featured,
	privateServer,
	privateTicket,
	clientVersion,
	created,
	updated,
	maxPlayers,
	(SELECT
		in.username AS username,
		"Playing" AS status # duh
	FROM $parent<-playing
	WHERE active) AS players,

	count(SELECT 1 FROM $parent<-likes) AS likeCount,
	count(SELECT 1 FROM $parent<-dislikes) AS dislikeCount,
	$user IN (SELECT * FROM $parent<-likes).in AS likes,
	$user IN (SELECT * FROM $parent<-dislikes).in AS dislikes
FROM $place WHERE !deleted;
