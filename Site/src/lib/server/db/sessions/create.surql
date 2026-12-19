BEGIN TRANSACTION;
LET $s = CREATE ONLY type::record("session", $hash);

RELATE $user->hasSession->$s;
IF $previous { DELETE $previous; };

record::id($s.id);
COMMIT TRANSACTION;
