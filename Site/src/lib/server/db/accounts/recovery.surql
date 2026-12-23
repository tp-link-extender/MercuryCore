BEGIN TRANSACTION;
LET $u = (SELECT email, id, locale FROM user WHERE emailLower = string::lowercase(string::trim($email)))[0]; # email addresses match case-insensitively, like registration
IF $u {
	# Expired codes are cleared, but links already sent stay valid until they expire: replacing them would let anyone who knows the address cancel a recovery the account owner just started
	DELETE recoveryCode WHERE user = $u.id AND expires < time::now();
	# At most 5 live links per account: older ones are dropped before a new one is made
	LET $old = (SELECT VALUE id FROM recoveryCode WHERE user = $u.id ORDER BY created DESC LIMIT 100 START 4);
	DELETE $old;
	CREATE recoveryCode SET hash = $hash, user = $u.id;
};
$u;
COMMIT TRANSACTION;
