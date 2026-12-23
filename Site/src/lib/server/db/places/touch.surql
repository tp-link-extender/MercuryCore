UPDATE $place SET updated = time::now(), clientVersion = $version ?? clientVersion RETURN NONE;
