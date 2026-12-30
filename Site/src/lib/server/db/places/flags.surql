SELECT
	iconVersion,
	joinsDisabled ?? false AS joinsDisabled,
	privateServer,
	privateTicket,
	clientVersion,
	mobileEnabled,
	customThumbnail,
	thumbnailVisibility,
	thumbnailVersion
FROM $place WHERE !deleted;
