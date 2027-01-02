# Compare the exact request or friendship that the player saw, then change it in the same transaction.
BEGIN TRANSACTION;
LET $members = SELECT id, in AS account FROM [$actor, $target]
	WHERE active AND joined IS NOT NONE AND out = $place AND !out.deleted
	AND out.storeLaunch IS NOT NONE AND profileLaunch = crypto::sha256(out.storeLaunch)
	AND out.runtimeTicket = $serverTicket AND !(in<-moderation[WHERE active]);
LET $user = $members[WHERE id = $actor][0].account;
LET $other = $members[WHERE id = $target][0].account;
IF $user IS NONE OR $other IS NONE OR $user = $other {
	"denied"
} ELSE {
	LET $existing = array::concat(
		(SELECT VALUE id FROM $user->friends WHERE out = $other),
		(SELECT VALUE id FROM $user<-friends WHERE in = $other)
	);
	LET $incoming = (SELECT VALUE id FROM $user<-request WHERE in = $other);
	LET $outgoing = (SELECT VALUE id FROM $user->request WHERE out = $other);
	LET $request = type::record("request", $version);
	LET $friend = type::record("friends", $version);
	IF $action = "unfriend" AND $friend IN $existing {
		LET $removed = (DELETE $friend RETURN BEFORE);
		LET $notices = $removed[WHERE notification != NONE].notification;
		DELETE $notices WHERE in = $user AND out = $other AND !read;
		"ok"
	} ELSE IF array::len($existing) > 0 {
		"stale"
	} ELSE IF $action = "cancel" AND $request IN $outgoing {
		LET $removed = (DELETE $request RETURN BEFORE);
		LET $notices = $removed[WHERE notification != NONE].notification;
		DELETE $notices WHERE in = $user AND out = $other AND !read;
		"ok"
	} ELSE IF $action = "decline" AND $request IN $incoming {
		LET $removed = (DELETE $request RETURN BEFORE);
		LET $notices = $removed[WHERE notification != NONE].notification;
		UPDATE $notices SET read = true WHERE out = $user AND !read;
		"ok"
	} ELSE IF ($action = "accept" AND $request IN $incoming) OR
		($action = "send" AND array::len($incoming) = 0 AND array::len($outgoing) = 0) {
		LET $mine = array::distinct(array::concat($user->friends->user, $user<-friends<-user));
		LET $theirs = array::distinct(array::concat($other->friends->user, $other<-friends<-user));
		IF array::len($mine) >= 200 OR array::len($theirs) >= 200 {
			"full"
		} ELSE {
			# Competing game actions involving either player must conflict and retry, including at the cap.
			UPDATE [$actor, $target] SET valid = false;
			IF $action = "accept" {
				LET $answered = (DELETE array::concat($incoming, $outgoing) RETURN BEFORE);
				LET $notices = $answered[WHERE notification != NONE].notification;
				UPDATE $notices SET read = true WHERE !read;
				LET $notice = fn::notify($user, $other, "NewFriend", NONE, record::id($user));
				RELATE $other->friends->$user SET notification = $notice[0].id;
			} ELSE {
				LET $notice = fn::notify($user, $other, "FriendRequest", NONE, record::id($user));
				RELATE $user->request->$other SET notification = $notice[0].id;
			};
			"ok"
		}
	} ELSE {
		"stale"
	}
};
COMMIT TRANSACTION;
