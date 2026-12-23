BEGIN TRANSACTION;
IF $user2 NOT IN $user->request->user {
	LET $notice = fn::notify($user, $user2, "FriendRequest", $note, $relativeId);
	RELATE $user->request->$user2 SET notification = $notice[0].id;
};
COMMIT TRANSACTION;
