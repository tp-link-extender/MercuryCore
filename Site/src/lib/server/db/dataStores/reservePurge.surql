# Block new runtime credentials during shutdown. Expiry recovers from a crashed Site.
UPDATE type::record("place", $id) SET purgeToken = rand::id(32), purgeUntil = time::now() + 60s
	WHERE !deleted AND name = $name AND (purgeUntil IS NONE OR purgeUntil <= time::now())
	RETURN VALUE purgeToken;
