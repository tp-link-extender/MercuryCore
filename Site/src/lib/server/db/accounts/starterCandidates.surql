# A single statement commits the marker and removes the temporary index together.
IF record::exists(stuff:starterPlacesV1) {
	NONE
} ELSE {
	LET $batch = SELECT id, username, pendingStarterPlace FROM user
		WHERE starterPlaceChecked IS NONE LIMIT 25;
	IF array::len($batch) = 0 {
		CREATE stuff:starterPlacesV1 SET completedAt = time::now() RETURN NONE;
		REMOVE INDEX IF EXISTS starterPlaceCheckedI ON user;
	};
	$batch
};
