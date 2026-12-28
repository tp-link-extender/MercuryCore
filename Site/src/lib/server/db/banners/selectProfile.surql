UPDATE $user SET profileLayout = $layout, bannerPlace = $place, profileBanner = NONE, pendingBanner = NONE, bannerSubmitted = NONE
WHERE $place IS NONE OR ($place.deleted = false AND $place.privateServer = false)
RETURN BEFORE;
