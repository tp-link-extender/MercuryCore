BEGIN TRANSACTION;
LET $visibility = IF $moderate { "Moderated" } ELSE { "Deleted" };
LET $text = IF $moderate { "[removed]" } ELSE { "[deleted]" };
IF $comment.visibility = "Visible" {
	LET $removed = UPDATE $comment SET
		visibility = $visibility,
		content += {
			text: $text,
		}
	WHERE IF $moderate {
		true 
	} ELSE {
		<-createdComment[0]<-user[0].id = $user
	} RETURN VALUE 1;
	IF $moderate AND $removed {
		LET $author = $comment<-createdComment[0]<-user[0].username ?? "an unknown user";
		fn::auditLog("Moderation", string::concat("Remove comment ", record::id($comment), " by ", $author), $user);
	};
	$removed;
};
COMMIT TRANSACTION;
