BEGIN TRANSACTION;
# The password may have been changed after the caller checked it, which has already ended every session, so a session is only made for the password that was checked.
# This has to write to the user rather than only read it: a password change running at the same time then conflicts with it, and whichever is retried sees the other
LET $current = (UPDATE $user SET lastOnline = time::now()
	WHERE hashedPassword = $hashedPassword
	RETURN VALUE id);
LET $created = array::len($current) > 0;

IF $created {
	LET $s = CREATE ONLY type::record("session", $hash);
	RELATE $user->hasSession->$s;
	IF $previous { DELETE $previous; };
};

$created;
COMMIT TRANSACTION;
