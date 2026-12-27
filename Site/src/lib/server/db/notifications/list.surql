SELECT
	record::id(id) AS id,
	created,
	detail,
	note,
	read,
	relativeId,
	type,
	# The current state of a quoted comment, so that deleted and moderated comments stop being quoted
	IF type IN ["AssetComment", "AssetCommentReply", "CommentReply", "ForumPostReply", "ForumReplyReply"] {
		type::record("comment", relativeId).visibility
	} AS commentVisibility,
	(SELECT status, username FROM $parent<-user)[0] AS sender
FROM (
	SELECT * FROM notification WHERE out = $user {{filter}} AND fn::userVisible(in, true)
	ORDER BY created {{direction}}, id {{direction}}
	LIMIT $pageSize START $offset
);
