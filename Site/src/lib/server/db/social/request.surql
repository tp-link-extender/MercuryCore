BEGIN TRANSACTION;
IF $user2 NOT IN $user->request->user {
	RELATE $user->request->$user2;
	fn::notify($user, $user2, "FriendRequest", $note, $relativeId);
};
COMMIT TRANSACTION;
