SELECT record::id(id) AS id, publicationHash, visibility
FROM asset WHERE publicationKey = $publicationKey AND type = 10 LIMIT 1;
