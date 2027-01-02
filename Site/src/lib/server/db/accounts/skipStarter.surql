BEGIN TRANSACTION;
LET $skipped = UPDATE $user SET pendingStarterPlace = NONE, starterPlaceChecked = true
	WHERE starterPlaceChecked IS NONE AND pendingStarterPlace = $place
	RETURN VALUE id;
LET $discard = !!$skipped[0] AND $place IS NOT NONE;
IF $discard {
	DELETE $place;
};
$discard;
COMMIT TRANSACTION;
