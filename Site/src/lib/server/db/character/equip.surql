BEGIN TRANSACTION;
# Hats are capped at 3; checked here so concurrent equips can't both pass a stale count.
# Re-equipping an already-worn hat doesn't count against the cap.
LET $hats = count(SELECT 1 FROM $user->wearing WHERE out.type = 8 AND out != $asset);
IF $isHat AND $hats >= 3 {
	RETURN false;
};
# Unequip if there's already a T-Shirt/Shirt/Pants/Face equipped.
# Also drop any existing edge for this asset, so equipping it twice can't duplicate the relation
IF $type {
	DELETE $user->wearing WHERE out.type = $type;
};
DELETE $user->wearing WHERE out = $asset;
RELATE $user->wearing->$asset;
RELATE $user->recentlyWorn->$asset;
RETURN true;
COMMIT TRANSACTION;
