UPDATE type::record("place", $id) UNSET purgeToken, purgeUntil WHERE purgeToken = $purgeId RETURN NONE;
