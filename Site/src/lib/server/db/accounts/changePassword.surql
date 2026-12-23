BEGIN TRANSACTION;
# Only replaces the password the user was checked against, so someone with an old password can't undo a change made since
LET $changed = array::len(UPDATE $user SET hashedPassword = $hashedPassword
	WHERE hashedPassword = $currentHash
	RETURN VALUE id) > 0;

IF $changed {
	# Log out everywhere, in case someone else has a session. The caller makes a new one for the user.
	DELETE session WHERE $user IN <-hasSession<-user;
	# A recovery link issued before the change must not be able to undo it
	DELETE recoveryCode WHERE user = $user;
};

$changed;
COMMIT TRANSACTION;
