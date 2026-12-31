BEGIN TRANSACTION;
LET $ids = $outfit.items ?? [];
LET $assets = $ids.map(|$id| type::record("asset", $id));
LET $allowed = SELECT VALUE id FROM $assets WHERE visibility = "Visible" AND type IN $wearable AND record::id(id) IN $owned;
LET $slots = SELECT VALUE type FROM $assets WHERE type IN $oneEquippable;
RETURN IF ($outfit IS NOT NONE AND $outfit.owner != $user)
	OR array::len($allowed) != array::len($ids)
	OR array::len($slots) != array::len(array::distinct($slots))
	OR count(SELECT 1 FROM $assets WHERE type = 8) > 3 {
	false
} ELSE {
	UPDATE $user SET avatarTask = NONE, appearanceChanged = time::now(), bodyColours = $outfit.colours ?? bodyColours RETURN NONE;
	LET $previousItems = SELECT VALUE out FROM $user->wearing;
	LET $newItems = $assets.filter(|$item| $item NOT IN $previousItems);
	DELETE $user->recentlyWorn WHERE out IN $newItems;
	FOR $item IN $newItems { RELATE $user->recentlyWorn->$item };
	DELETE $user->wearing;
	FOR $item IN $assets {
		RELATE $user->wearing->$item;
	};
	true
};
COMMIT TRANSACTION;
