BEGIN TRANSACTION;
LET $now = time::now();
LET $s = SELECT id, created, expires FROM ONLY $sess;

# An expired session is deleted and treated as missing, so it can't be used for one more request
IF $s AND $s.expires < $now {
	DELETE $sess;
};
LET $s = IF $s AND $s.expires >= $now { $s } ELSE { NONE };

# Sessions in use are extended once less than 15 days are left, and the hooks renew the cookie at the same time. A session can't be extended past 90 days from its creation, so a stolen token doesn't last forever
LET $until = IF $s { array::min([$s.created + 90d, $now + 30d]) } ELSE { NONE };
LET $extended = !!$s AND $s.expires < $now + 15d AND $until > $s.expires;
IF $extended {
	UPDATE $sess SET expires = $until;
};

# Only what every request needs: the hooks read the theme and CSS, and the layout shows the rest.
# Anything else a page needs is loaded by that page.
LET $u = (SELECT
	record::id(id) AS id,
	css,
	locale,
	IF pendingStarterPlace { record::id(pendingStarterPlace) } AS pendingStarterPlace,
	permissionLevel,
	status,
	theme,
	username
FROM $sess<-hasSession<-user WHERE $s)[0];

{
	extended: $extended,
	session: IF $s { record::id($s.id) } ELSE { NONE },
	user: $u,
};
COMMIT TRANSACTION;
