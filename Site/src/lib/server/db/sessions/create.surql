BEGIN TRANSACTION;
LET $s = CREATE ONLY session;

RELATE $user->hasSession->$s;

record::id($s.id);
COMMIT TRANSACTION;
