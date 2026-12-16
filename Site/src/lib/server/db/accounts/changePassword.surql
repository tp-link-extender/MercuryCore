BEGIN TRANSACTION;
UPDATE $user SET hashedPassword = $hashedPassword;
# Log out everywhere, in case someone else has a session. The caller makes a new one for the user.
DELETE session WHERE $user IN <-hasSession<-user;
# A recovery link issued before the change must not be able to undo it
DELETE recoveryCode WHERE user = $user;
COMMIT TRANSACTION;
