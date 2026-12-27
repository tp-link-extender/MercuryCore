count(SELECT 1 FROM place
	WHERE !deleted AND customThumbnail AND thumbnailVisibility = "Pending" AND thumbnailVersion IS NOT NONE);

SELECT record::id(id) AS id, name, thumbnailVersion AS version,
	IF thumbnailUploader AND fn::userVisible(thumbnailUploader, true) { thumbnailUploader.username } AS uploader,
	thumbnailSubmitted AS submitted
OMIT submitted
FROM place WHERE !deleted AND customThumbnail AND thumbnailVisibility = "Pending" AND thumbnailVersion IS NOT NONE
ORDER BY submitted ASC, id ASC
LIMIT $limit START $offset;
