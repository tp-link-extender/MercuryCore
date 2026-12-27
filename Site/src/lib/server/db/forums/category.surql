{
	LET $found = (SELECT id, name FROM forumCategory
		WHERE string::lowercase(name) = string::lowercase($category))[0];
	IF $found = NONE { RETURN NONE };

	LET $type = ["forum", record::id($found.id)];
	# The page's posts are found by their ids first, as SurrealDB otherwise computes the author of every comment on the Site
	LET $ids = SELECT VALUE id FROM (
		SELECT id, pinned, score FROM comment
		WHERE type = $type AND visibility = "Visible" AND fn::authorVisible(id)
		ORDER BY pinned DESC, score DESC
		LIMIT 15 START ($page - 1) * 15
	);
	RETURN {
		name: $found.name,
		posts: (SELECT
			record::id(id) AS id,
			author,
			created,
			dislikes,
			likes,
			pinned,
			score,
			visibility,
			fn::currentContent($this.content) AS currentContent
		FROM $ids)
	};
};

math::max([
	(SELECT VALUE
		math::ceil(<float> count(
			SELECT 1 FROM comment
			WHERE type = ["forum", record::id($parent.id)]
				AND visibility = "Visible" AND fn::authorVisible(id)
		) / 15)
	FROM forumCategory 
	WHERE string::lowercase(name) = string::lowercase($category))[0] OR 0,
	1
]);
