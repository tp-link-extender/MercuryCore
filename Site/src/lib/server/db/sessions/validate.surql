BEGIN TRANSACTION;
LET $now = time::now();
LET $s = SELECT id, created, expires FROM ONLY $sess;

# An expired session is deleted and treated as missing, so it can't be used for one more request
IF $s AND $s.expires < $now {
	DELETE $sess;
};
LET $s = IF $s AND $s.expires >= $now { $s } ELSE { NONE };

# Sessions in use are extended in the database once less than 15 days are left, as the cookie's maxAge is renewed on every request. A session can't be extended past 90 days from its creation, so a stolen token doesn't last forever
LET $cap = IF $s { $s.created + 90d } ELSE { NONE };
IF $s AND $s.expires < $now + 15d AND $cap > $now {
	UPDATE $sess SET expires = IF $cap < $now + 30d { $cap } ELSE { $now + 30d };
};

# Only what every request needs: the hooks read the theme and CSS, and the layout shows the rest.
# Anything else a page needs is loaded by that page.
LET $u = (SELECT
	record::id(id) AS id,
	css,
	locale,
	permissionLevel,
	status,
	theme,
	username
FROM $sess<-hasSession<-user WHERE $s)[0];

{
	session: IF $s { record::id($s.id) } ELSE { NONE },
	user: $u,
};
COMMIT TRANSACTION;
