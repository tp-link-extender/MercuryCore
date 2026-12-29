BEGIN TRANSACTION;
LET $place = type::record("place", $store[0]);
RETURN IF $launch = NONE OR (SELECT VALUE storeLaunch FROM ONLY $place WHERE !deleted) != $launch {
	RETURN { error: "Inactive launch" };
} ELSE {
	LET $ids = $keys.map(|$key| type::record("dataStoreEntry", array::append($store, $key)));
	# Legacy Studio decides its own batch length. Check the total before returning a large batch.
	LET $used = IF array::len($ids) > 8 {
		(SELECT math::sum(bytes::len(<bytes> serialised)) AS used FROM $ids GROUP ALL)[0].used
	} ELSE { 0 };
	RETURN IF $used > 2097152 {
		RETURN { error: "Read budget exceeded" };
	} ELSE {
		RETURN SELECT id[4] AS entry, serialised FROM $ids;
	};
};
COMMIT TRANSACTION;
