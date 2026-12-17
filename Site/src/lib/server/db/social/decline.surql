BEGIN TRANSACTION;
LET $requests = (DELETE $user2->request WHERE out = $user RETURN BEFORE);
LET $notices = $requests[WHERE notification != NONE].notification;
UPDATE $notices SET read = true WHERE out = $user AND !read;
COMMIT TRANSACTION;
