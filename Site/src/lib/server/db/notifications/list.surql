SELECT
	record::id(id) AS id,
	created,
	note,
	read,
	relativeId,
	type,
	(SELECT status, username FROM $parent<-user)[0] AS sender
FROM (
	SELECT * FROM notification WHERE out = $user {{filter}}
	ORDER BY created {{direction}}, id {{direction}}
	LIMIT $pageSize START $offset
);
