BEGIN TRANSACTION;
DELETE $user2->request WHERE out = $user;
UPDATE $user2->notification SET read = true WHERE out = $user AND type = "FriendRequest" AND !read;
RELATE $user2->friends->$user;
fn::notify($user, $user2, "NewFriend", $note, $relativeId);
COMMIT TRANSACTION;
