UPDATE type::record("place", $id) SET storeLaunch = NONE WHERE storeLaunch = $launch RETURN NONE;
