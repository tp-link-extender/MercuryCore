IF $remove {
	DELETE $note;
} ELSE {
	UPSERT $note SET text = $text, song = $song ?? NONE, expires = time::now() + 24h;
};
