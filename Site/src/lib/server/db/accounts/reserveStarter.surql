BEGIN TRANSACTION;
LET $reserved = UPDATE $user SET pendingStarterPlace = $starterPlace
	WHERE starterPlaceChecked IS NONE AND pendingStarterPlace IS NONE
	RETURN VALUE id;
IF $reserved[0] {
	CREATE $starterPlace CONTENT $settings RETURN NONE;
};
$reserved[0];
COMMIT TRANSACTION;
