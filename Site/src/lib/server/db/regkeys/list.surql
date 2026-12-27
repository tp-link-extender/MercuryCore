SELECT
	record::id(id) AS id,
	created,
	usesLeft,
	expiry,
	(SELECT status, username FROM $parent.creator WHERE fn::userVisible(id, true))[0] AS creator
FROM regKey ORDER BY created DESC;
