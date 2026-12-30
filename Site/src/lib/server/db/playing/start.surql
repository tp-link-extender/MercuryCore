BEGIN TRANSACTION;
# Only the user's latest ticket works
DELETE (SELECT VALUE id FROM $user->playing WHERE valid);
fn::tidySessions(SELECT VALUE id FROM $place<-playing);
# todo: check ping is correct (server hasn't actually pung)
RELATE $user->playing->$place
	SET accessHash = IF $privateTicket { crypto::sha256($privateTicket) } ELSE { NONE },
		mobile = $mobile ?? false
	RETURN VALUE record::id(id);
COMMIT TRANSACTION;
