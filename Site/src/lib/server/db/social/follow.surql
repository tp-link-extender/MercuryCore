BEGIN TRANSACTION;
IF $user2 NOT IN $user->follows->user {
	LET $notice = fn::notify($user, $user2, "Follower", NONE, $relativeId);
	RELATE $user->follows->$user2 SET notification = $notice[0].id;
};
COMMIT TRANSACTION;
