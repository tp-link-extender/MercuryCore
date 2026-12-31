BEGIN TRANSACTION;
LET $slots = SELECT VALUE type FROM $children WHERE type IN $oneEquippable;
LET $incoming = count(SELECT id FROM $children WHERE type = 8);
RETURN IF array::len($slots) != array::len(array::distinct($slots)) OR $incoming > 3 {
	false
} ELSE {
	UPDATE $user SET avatarTask = NONE, appearanceChanged = time::now() RETURN NONE;
	# Existing package parts are counted only once when making room for incoming hats.
	DELETE $user->wearing WHERE out IN $children OR out.type IN $slots;
	IF $incoming > 0 {
		LET $keep = 3 - $incoming;
		LET $hats = SELECT id, time FROM $user->wearing WHERE out.type = 8 ORDER BY time DESC, id DESC START $keep;
		FOR $old IN $hats { DELETE $old.id };
	};
	FOR $child IN $children { RELATE $user->wearing->$child };
	LET $recent = array::union($children, [$asset]);
	DELETE $user->recentlyWorn WHERE out IN $recent;
	FOR $item IN $recent { RELATE $user->recentlyWorn->$item };
	true
};
COMMIT TRANSACTION;
