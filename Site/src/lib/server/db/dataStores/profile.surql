BEGIN TRANSACTION;
LET $place = type::record("place", $id);
LET $state = SELECT storeLaunch, profileCount, profileBytes FROM ONLY $place WHERE !deleted;
LET $opening = $sequence = 0;
LET $cutoff = time::now() - 90s;
LET $admission = SELECT in AS account, joined FROM ONLY type::record("playing", $ticket)
	WHERE out = $place AND joined != NONE AND profileLaunch = crypto::sha256($launch)
		AND (($opening AND active AND !(in<-moderation[WHERE active])) OR (!$opening AND ping > $cutoff));
# An archived session can only finish a save using its existing launch-bound lease.
LET $owner = IF $admission.account != NONE { $admission.account } ELSE IF !$opening {
	(SELECT VALUE user FROM ONLY type::record("playHistory", $ticket)
		WHERE place = $place AND joined != NONE AND ping > $cutoff)
};
RETURN IF $launch = NONE OR $state.storeLaunch != $launch OR $owner = NONE {
	RETURN { error: "Inactive profile" };
} ELSE {
	LET $key = [$id, record::id($owner)];
	LET $row = type::record("playerProfile", $key);
	LET $lease = type::record("profileLease", $key);
	LET $current = SELECT * FROM ONLY $lease;
	LET $old = SELECT VALUE xml FROM ONLY $row;
	LET $empty = "<Table></Table>";
	IF $opening {
		IF record::id($owner) != $account OR ($current.joined != NONE AND $current.joined >= $admission.joined) {
			RETURN { error: "Invalid join" };
		};
		# Fence retirement even if the profile has never been saved.
		UPDATE $place SET storeRevision = (storeRevision ?? 0) + 1 RETURN NONE;
		UPSERT $lease SET session = $sessionHash, player = $player, joined = $admission.joined, sequence = 0 RETURN NONE;
		RETURN { data: $old ?? $empty };
	};
	IF $current.session != $sessionHash OR $current.player != $player OR $current.sequence > $sequence {
		RETURN { error: "Stale profile" };
	};
	# If a reply was lost, acknowledge only the exact snapshot already committed.
	IF $current.sequence = $sequence {
		IF ($old ?? $empty) = $xml { RETURN { data: "" }; };
		RETURN { error: "Stale profile" };
	};
	LET $clear = $xml = $empty;
	IF $old = $xml OR ($clear AND $old = NONE) {
		UPDATE $lease SET sequence = $sequence RETURN NONE;
		RETURN { data: "" };
	};
	LET $growth = (IF $clear { 0 } ELSE { bytes::len(<bytes> $xml) }) - bytes::len(<bytes> ($old ?? ""));
	LET $count = ($state.profileCount ?? 0) + IF $clear { -1 } ELSE IF $old = NONE { 1 } ELSE { 0 };
	LET $used = ($state.profileBytes ?? 0) + $growth;
	IF ($old = NONE AND $count > 100000) OR ($growth > 0 AND $used > 268435456) {
		RETURN { error: "Storage quota exceeded" };
	};
	UPDATE $lease SET sequence = $sequence RETURN NONE;
	UPDATE $place SET profileCount = $count, profileBytes = $used,
		storeRevision = (storeRevision ?? 0) + 1 RETURN NONE;
	IF $clear {
		DELETE $row RETURN NONE;
	} ELSE {
		UPSERT $row SET xml = $xml, session = $sessionHash, player = $player,
			sequence = $sequence, joined = $current.joined RETURN NONE;
	};
	RETURN { data: "" };
};
COMMIT TRANSACTION;
