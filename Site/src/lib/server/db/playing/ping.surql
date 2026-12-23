# Only a claimed session that is still within its maximum lifetime can be kept alive, so an unclaimed or long-finished ticket can't be pinged to fake a player
UPDATE $playing SET ping = time::now() WHERE claimed IS NOT NONE AND created > time::now() - 1d;
