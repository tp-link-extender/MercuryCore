count(SELECT 1 FROM asset WHERE visibility = "Pending" AND type IN [2, 3, 4, 5, 8, 10, 11, 12, 13, 17, 18, 19]);

SELECT
	fileVersion,
	record::id(id) AS id,
	created,
	name,
	reviewToken,
	type,
	(SELECT record::id(id) AS id, name
	FROM $parent->imageAsset->asset)[0] AS imageAsset
OMIT created
FROM asset WHERE visibility = "Pending"
	AND type IN [2, 3, 4, 5, 8, 10, 11, 12, 13, 17, 18, 19]
ORDER BY created ASC, id ASC
LIMIT $limit START $offset;
