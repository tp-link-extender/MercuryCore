BEGIN TRANSACTION;
LET $place = type::record("place", $store[0]);
LET $state = SELECT storeLaunch, storeBytes, storeKeys, storeRevision FROM ONLY $place WHERE !deleted;
LET $row = type::record("dataStoreEntry", array::append($store, $entry));
LET $old = SELECT * FROM ONLY $row;
LET $number = IF $delta != NULL { ($old.score ?? 0) + $delta } ELSE { $score ?? NONE };
RETURN IF $launch = NONE OR $state.storeLaunch != $launch {
	RETURN { error: "Inactive launch" };
} ELSE IF $expected != NULL AND $expected != ($old.serialised ?? "") {
	RETURN { error: "Conflict", currentValue: $old.serialised ?? "" };
} ELSE IF $delta != NULL AND $old != NONE AND $old.score = NONE {
	RETURN { error: "Cannot increment a non-integer" };
} ELSE IF $number != NONE AND ($number < -9007199254740991 OR $number > 9007199254740991) {
	RETURN { error: "Integer out of range" };
} ELSE {
	LET $text = IF $delta != NULL { <string> $number } ELSE { $serialised };
	# Count pre-quota saves once, using the place prefix of the record ID.
	LET $initial = IF $state.storeKeys = NONE {
		(SELECT count() AS total, math::sum(bytes::len(<bytes> serialised)) AS used
			FROM dataStoreEntry:[$store[0]]..[$store[0] + 1] GROUP ALL)[0];
	};
	LET $count = $state.storeKeys ?? $initial.total ?? 0;
	LET $used = $state.storeBytes ?? $initial.used ?? 0;
	LET $added = IF $old = NONE { 1 } ELSE { 0 };
	LET $growth = bytes::len(<bytes> $text) - bytes::len(<bytes> ($old.serialised ?? ""));
	IF ($added > 0 AND $count + $added > $keyLimit) OR ($growth > 0 AND $used + $growth > $byteLimit) {
		RETURN { error: "Storage quota exceeded" };
	};
	# Force a write conflict with retirement, deletion, or another quota decision, including equal-size writes.
	UPDATE $place SET storeKeys = $count + $added, storeBytes = $used + $growth,
		storeRevision = ($state.storeRevision ?? 0) + 1 RETURN NONE;
	UPSERT $row SET serialised = $text, score = $number, board = $board ?? NONE;
	RETURN { data: $text };
};
COMMIT TRANSACTION;
