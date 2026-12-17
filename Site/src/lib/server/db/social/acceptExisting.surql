BEGIN TRANSACTION;
LET $accepted = (DELETE $user2->request WHERE out = $user RETURN BEFORE);
LET $notices = $accepted[WHERE notification != NONE].notification;
UPDATE $notices SET read = true WHERE out = $user AND !read;
IF array::len($accepted) > 0 AND $user NOT IN $user2->friends->user AND $user2 NOT IN $user->friends->user {
	LET $notice = fn::notify($user, $user2, "NewFriend", $note, $relativeId);
	RELATE $user2->friends->$user SET notification = $notice[0].id;
};
COMMIT TRANSACTION;
