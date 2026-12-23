BEGIN TRANSACTION;
LET $accepted = (DELETE $user2->request WHERE out = $user RETURN BEFORE);
IF array::len($accepted) > 0 {
	# Users who ask each other at the same moment each have a request, so accepting one answers the other
	LET $crossed = (DELETE $user->request WHERE out = $user2 RETURN BEFORE);
	LET $notices = array::concat($accepted, $crossed)[WHERE notification != NONE].notification;
	UPDATE $notices SET read = true WHERE !read;

	IF $user NOT IN $user2->friends->user AND $user2 NOT IN $user->friends->user {
		LET $notice = fn::notify($user, $user2, "NewFriend", $note, $relativeId);
		RELATE $user2->friends->$user SET notification = $notice[0].id;
	};
};
COMMIT TRANSACTION;
