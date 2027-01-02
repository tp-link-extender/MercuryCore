# One transaction, and stuff:initialAccount can only be created once, so two requests at the same time can't both create a level-5 account
BEGIN TRANSACTION;
IF count(SELECT 1 FROM user) > 0 {
	THROW "There's already an account registered";
};
CREATE stuff:initialAccount SET created = time::now();
LET $u = CREATE ONLY user CONTENT {
	bodyColours: $bodyColours,
	email: "",
	hashedPassword: $hashedPassword,
	locale: $locale,
	permissionLevel: 5,
	pendingStarterPlace: $starterPlace,
	username: $username,
} RETURN VALUE id;
IF $u {
	CREATE $starterPlace CONTENT $settings RETURN NONE;
};
$u;
COMMIT TRANSACTION;
