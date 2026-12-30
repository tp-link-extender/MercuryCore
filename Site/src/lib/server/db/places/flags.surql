SELECT
	iconVersion,
	joinsDisabled ?? false AS joinsDisabled,
	privateServer,
	privateTicket,
	clientVersion,
	customThumbnail,
	thumbnailVisibility,
	thumbnailVersion
FROM $place WHERE !deleted;
