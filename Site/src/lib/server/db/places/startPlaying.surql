BEGIN TRANSACTION;
# Tickets that were never claimed are deleted, as every session a user has ever had is read to find their status
DELETE (SELECT VALUE id FROM $user->playing WHERE valid);
# todo: check ping is correct (server hasn't actually pung)
RELATE $user->playing->$place RETURN VALUE record::id(id);
COMMIT TRANSACTION;
