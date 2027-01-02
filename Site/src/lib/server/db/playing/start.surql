BEGIN TRANSACTION;
# Only the user's latest ticket works
DELETE (SELECT VALUE id FROM $user->playing WHERE valid);
fn::tidySessions(SELECT VALUE id FROM $place<-playing);
LET $code = rand::id();
# A moderation can be applied after the Site authorises the request.
IF $user<-moderation[WHERE active] { [] } ELSE {
	# A concurrent moderation must either see this ticket or force issuance to retry against the ban.
	UPDATE $user SET playRevision = (playRevision ?? 0) + 1 RETURN NONE;
	RELATE $user->playing->$place
		SET codeHash = crypto::sha256($code), accessHash = IF $privateTicket { crypto::sha256($privateTicket) } ELSE { NONE },
			mobile = $mobile ?? false
		RETURN VALUE $code;
};
COMMIT TRANSACTION;
