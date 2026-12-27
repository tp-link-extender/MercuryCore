{
	LET $audience = array::distinct(array::concat(
		[$user],
		$user->friends->user, $user<-friends<-user,
		$user->follows->user, $user<-follows<-user
	));
	# Page from the last visible post so new activity cannot shift the next page.
	LET $boundary = $after.created;
	LET $ids = SELECT VALUE id FROM (
		SELECT id, created, IF $oldest { created } ELSE { NONE } AS ascending
		FROM array::flatten((SELECT VALUE ->createdComment->comment FROM $audience))
		WHERE type = ["status"] AND visibility = "Visible"
			AND ($after IS NONE
				OR (created = $boundary AND id < $after)
				OR ($oldest AND created > $boundary)
				OR (!$oldest AND created < $boundary))
		ORDER BY ascending ASC, created DESC, id DESC
		LIMIT $limit
	);
	RETURN SELECT record::id(id) AS id, author, created,
		fn::currentContent(content) AS currentContent,
		count(<-commentLink<-comment[WHERE visibility = "Visible"]) AS replies
	FROM $ids;
};
