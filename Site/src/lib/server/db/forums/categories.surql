SELECT
	description,
	{
		LET $type = ["forum", record::id(id)];
		# The post is found by its id first, as SurrealDB otherwise computes the author of every comment on the Site
		LET $latest = SELECT VALUE id FROM (
			SELECT id, created FROM comment
			WHERE type = $type AND visibility = "Visible" AND fn::authorVisible(id)
			ORDER BY created DESC LIMIT 1
		);
		# Without the time it was created, which the list doesn't show
		RETURN (SELECT
			record::id(id) AS id,
			author,
			fn::currentContent($this.content) AS currentContent
		FROM $latest)[0];
	} AS latestPost,
	name,
	{
		LET $type = ["forum", record::id(id)];
		RETURN count(SELECT 1 FROM comment WHERE type = $type AND visibility = "Visible" AND fn::authorVisible(id));
	} AS postCount
FROM forumCategory;
