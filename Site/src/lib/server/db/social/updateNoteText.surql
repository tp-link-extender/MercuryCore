UPDATE $note SET text = $text, expires = time::now() + 24h
	WHERE expires > time::now() AND song.id = $track
	RETURN VALUE id;
