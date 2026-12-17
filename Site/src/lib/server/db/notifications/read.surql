UPDATE $notification SET read = true WHERE out = $user
RETURN type, relativeId, { username: in.username } AS sender;
