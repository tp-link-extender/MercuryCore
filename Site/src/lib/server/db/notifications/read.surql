UPDATE $notification SET read = true WHERE out = $user AND fn::userVisible(in, true)
RETURN type, relativeId, { username: in.username } AS sender;
