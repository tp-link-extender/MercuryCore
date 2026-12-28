IF $remove {
	DELETE $note;
} ELSE {
	UPSERT $note SET text = $text, expires = time::now() + 24h;
};
