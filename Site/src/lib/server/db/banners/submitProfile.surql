UPDATE $user SET
	profileLayout = $layout,
	profileBanner = IF $autoApprove { $version } ELSE { profileBanner },
	bannerPlace = IF $autoApprove { NONE } ELSE { bannerPlace },
	pendingBanner = IF $autoApprove { NONE } ELSE { $version },
	bannerSubmitted = IF $autoApprove { NONE } ELSE { time::now() }
RETURN BEFORE;
