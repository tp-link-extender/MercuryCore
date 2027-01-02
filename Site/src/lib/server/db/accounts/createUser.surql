BEGIN TRANSACTION;

LET $keyUpdate = IF $key {
	UPDATE $key SET usesLeft -= 1
	WHERE usesLeft > 0 AND (expiry IS NONE OR expiry > time::now())
	RETURN AFTER
} ELSE {
	[true]
};

LET $u = IF $key AND array::len($keyUpdate) = 0 {
	NONE
} ELSE {
	CREATE ONLY user CONTENT {
		bodyColours: $bodyColours,
		email: string::lowercase(string::trim($email)),
		hashedPassword: $hashedPassword,
		locale: $locale,
		permissionLevel: $permissionLevel,
		pendingStarterPlace: $starterPlace,
		username: $username,
	} RETURN VALUE id
};

IF $u AND $key {
	RELATE $u->used->$key;
};

IF $u {
	CREATE $starterPlace CONTENT $settings RETURN NONE;
};
$u;

COMMIT TRANSACTION;
