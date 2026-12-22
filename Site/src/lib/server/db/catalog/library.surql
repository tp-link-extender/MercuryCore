RETURN count(SELECT 1 FROM $ids WHERE type = $type);

SELECT name, fileVersion, price, forSale, record::id(id) AS id, created
OMIT created
FROM $ids WHERE type = $type
ORDER BY created DESC, id DESC
LIMIT $limit START $offset;
