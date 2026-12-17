BEGIN TRANSACTION;
LET $removed = (DELETE $user->request WHERE out = $user2 RETURN BEFORE);
LET $notices = $removed[WHERE notification != NONE].notification;
DELETE $notices WHERE in = $user AND out = $user2 AND !read;
COMMIT TRANSACTION;
