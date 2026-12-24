BEGIN TRANSACTION;
# Only a claimed session that is still within its maximum lifetime can be kept alive, so an unclaimed or long-finished ticket can't be pinged to fake a player
IF $playing.claimed IS NOT NONE AND $playing.created > time::now() - 1d {
	# A session that missed its pings gave up its slot, so it needs a free one to count again
	LET $lapsed = !$playing.active;
	IF $lapsed {
		UPDATE $playing.out SET lastSlotTaken = time::now() RETURN NONE;
	};
	IF !$lapsed OR !fn::placeFull($playing.out, $playing.in) {
		UPDATE $playing SET ping = time::now() RETURN NONE;
	};
};

record::exists($playing) OR record::exists($ended);
COMMIT TRANSACTION;
