BEGIN TRANSACTION;
LET $s = CREATE ONLY type::record("session", $hash);

RELATE $user->hasSession->$s;

record::id($s.id);
COMMIT TRANSACTION;
