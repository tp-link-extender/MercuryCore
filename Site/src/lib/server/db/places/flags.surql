SELECT
	iconVersion,
	privateServer,
	privateTicket,
	clientVersion,
	customThumbnail,
	thumbnailVisibility,
	thumbnailVersion
FROM $place WHERE !deleted;
