SELECT record::id(id) AS id, name, deleted, privateServer, publicationHash
FROM place WHERE publicationKey = $publicationKey;
