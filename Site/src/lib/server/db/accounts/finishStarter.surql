BEGIN TRANSACTION;
IF $user.pendingStarterPlace = $place {
	# Saving any privacy choice sets joinsDisabled, including false for link-only access.
	UPDATE $place SET privateServer = false WHERE joinsDisabled IS NONE;
	UPDATE $user SET pendingStarterPlace = NONE, starterPlaceChecked = true;
};
COMMIT TRANSACTION;
