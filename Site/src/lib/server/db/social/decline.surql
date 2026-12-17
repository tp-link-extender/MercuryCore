BEGIN TRANSACTION;
DELETE $user2->request WHERE out = $user;
UPDATE $user2->notification SET read = true WHERE out = $user AND type = "FriendRequest" AND !read;
COMMIT TRANSACTION;
