{
	LET $type = ["asset", record::id($asset)];
	# The comments are found by their ids first, as SurrealDB otherwise computes the author of every comment on the Site
	LET $comments = SELECT VALUE id FROM comment WHERE type = $type;
	RETURN SELECT
		record::id(id) AS id,
		name,
		fileVersion,
		price,
		originalPrice ?? price AS originalPrice,
		forSale,
		type,
		visibility,

		# package contents are not selected here: the Economy service knows what's inside a package, so the load function adds them as items (the page reads that unconditionally)

		fn::currentContent($this.description) AS description,
		array::flatten($comments.map(|$comment| fn::getComments($comment, 1, $user))) AS comments
	FROM $asset;
};
