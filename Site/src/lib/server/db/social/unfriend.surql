BEGIN TRANSACTION;
LET $removed = (DELETE $user<-friends WHERE in = $user2 RETURN BEFORE);
DELETE $user->friends WHERE out = $user2;
LET $notices = $removed[WHERE notification != NONE].notification;
DELETE $notices WHERE in = $user AND out = $user2 AND !read;
COMMIT TRANSACTION;
