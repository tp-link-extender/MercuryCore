SELECT record::id(id) AS id, name, customThumbnail, thumbnailVisibility, thumbnailVersion
FROM place WHERE id IN $ids AND !deleted
ORDER BY name COLLATE NUMERIC ASC, id ASC;
