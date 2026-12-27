SELECT
	category,
	note,
	time,
	url,
	record::id(id) AS id,
	(SELECT status, username FROM $parent->user WHERE fn::userVisible(id, true))[0] AS reportee,
	(SELECT status, username FROM $parent<-user WHERE fn::userVisible(id, true))[0] AS reporter
FROM report ORDER BY time DESC LIMIT 500;
