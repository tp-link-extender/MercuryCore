BEGIN TRANSACTION;
LET $matched = UPDATE $user SET
	profileBanner = IF $approve { $version } ELSE { profileBanner },
	bannerPlace = IF $approve { NONE } ELSE { bannerPlace },
	pendingBanner = NONE,
	bannerSubmitted = NONE
	WHERE pendingBanner = $version RETURN BEFORE;
IF array::len($matched) {
	fn::auditLog("Moderation", $note, $reviewer);
};
RETURN { reviewed: array::len($matched) > 0, previous: $matched[0].profileBanner };
COMMIT TRANSACTION;
