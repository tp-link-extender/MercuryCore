BEGIN TRANSACTION;
LET $out = UPDATE user SET hashedPassword = $npassword
	WHERE usernameLower = string::lowercase($username)
	RETURN VALUE id;

# Log the user out everywhere, in case whoever had the old password still has a session
FOR $u IN $out {
	DELETE session WHERE $u IN <-hasSession<-user;
};

# Recovery links issued before the change must not be able to undo it
DELETE recoveryCode WHERE user IN $out;

array::len($out) == 1;
COMMIT TRANSACTION;
