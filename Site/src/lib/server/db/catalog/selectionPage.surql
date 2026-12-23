RETURN {
	LET $count = count(SELECT 1 FROM $ids WHERE type = 10 AND visibility IN ["Visible", "Pending"]);
	LET $pages = math::max([1, <int>math::ceil(<float>$count / $limit)]);
	LET $page = math::min([$pages, math::max([1, $requested])]);
	LET $offset = ($page - 1) * $limit;

	RETURN {
		page: $page,
		pages: $pages,
		models: (SELECT record::id(id) AS id, fileVersion, name, type, visibility
			FROM $ids WHERE type = 10 AND visibility IN ["Visible", "Pending"]
			ORDER BY name COLLATE, id LIMIT $limit START $offset)
	};
};
