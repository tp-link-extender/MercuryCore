count(SELECT 1 FROM asset WHERE visibility = "Pending" AND type IN [2, 8, 11, 12, 13, 17, 18, 19]);

SELECT
	record::id(id) AS id,
	created,
	name,
	type,
	(SELECT record::id(id) AS id, name
	FROM $parent->imageAsset->asset)[0] AS imageAsset
OMIT created
FROM asset WHERE visibility = "Pending"
	AND type IN [2, 8, 11, 12, 13, 17, 18, 19]
ORDER BY created ASC, id ASC
LIMIT $limit START $offset;
