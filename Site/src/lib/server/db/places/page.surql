SELECT
	record::id(id) AS id,
	name,
	fn::currentContent($this.description) AS description,
	serverPing,
	serverTicket,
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
	WHERE claimed IS NOT NONE AND created > time::now() - 1d AND ping > time::now() - 35s) AS players,

	count(SELECT 1 FROM $parent<-likes) AS likeCount,
	count(SELECT 1 FROM $parent<-dislikes) AS dislikeCount,
	$user IN (SELECT * FROM $parent<-likes).in AS likes,
	$user IN (SELECT * FROM $parent<-dislikes).in AS dislikes
FROM $place;
