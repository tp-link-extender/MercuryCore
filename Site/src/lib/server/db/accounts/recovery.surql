BEGIN TRANSACTION;
LET $u = (SELECT id FROM user WHERE emailLower = string::lowercase(string::trim($email)))[0].id; # email addresses match case-insensitively, like registration
IF $u {
	# Expired codes are cleared, but links already sent stay valid until they expire: replacing them would let anyone who knows the address cancel a recovery the account owner just started
	DELETE recoveryCode WHERE user = $u AND expires < time::now();
	CREATE recoveryCode SET hash = $hash, user = $u;
};
!!$u;
COMMIT TRANSACTION;
