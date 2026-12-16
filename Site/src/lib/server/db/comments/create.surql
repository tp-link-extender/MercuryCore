BEGIN TRANSACTION;
LET $c = CREATE ONLY comment CONTENT {
	content: [{
		text: $content,
	}],
	type: $type,
};

RELATE $user->createdComment->$c;
RELATE $user->likes->$c;
IF $comment {
	RELATE $c->commentLink->$comment;
};

record::id($c.id);
COMMIT TRANSACTION;
