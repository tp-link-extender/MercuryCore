BEGIN TRANSACTION;
LET $requests = (DELETE $user2->request WHERE out = $user RETURN BEFORE);
LET $notices = $requests[WHERE notification != NONE].notification;
UPDATE $notices SET read = true WHERE out = $user AND !read;
IF array::len($requests) > 0 {
	LET $notice = fn::notify($user, $user2, "NewFriend", $note, $relativeId);
	RELATE $user2->friends->$user SET notification = $notice[0].id;
};
COMMIT TRANSACTION;
