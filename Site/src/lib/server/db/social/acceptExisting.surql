BEGIN TRANSACTION;
# Only a request that this statement actually removed is accepted, so concurrent accepts can't relate the pair twice
LET $accepted = DELETE $user2->request WHERE out = $user RETURN BEFORE;
IF array::len($accepted) > 0 AND $user NOT IN $user2->friends->user AND $user2 NOT IN $user->friends->user {
	RELATE $user2->friends->$user;
	fn::notify($user, $user2, "NewFriend", $note, $relativeId);
};
COMMIT TRANSACTION;
