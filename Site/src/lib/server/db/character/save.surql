BEGIN TRANSACTION;
LET $worn = SELECT id, out, time FROM $user->wearing ORDER BY time ASC, id ASC;
LET $items = $worn.map(|$row| record::id($row.out));
RETURN IF $user.avatarRender != $version OR $user.avatarTask != type::record("render", $version) {
	false
} ELSE IF $outfit IS NONE {
	CREATE outfit SET owner = $user, name = $name, items = $items, colours = $user.bodyColours, thumbnail = $image;
	true
} ELSE {
	LET $replaced = UPDATE $outfit SET items = $items, colours = $user.bodyColours, thumbnail = $image, updated = time::now() WHERE owner = $user RETURN VALUE id;
	array::len($replaced) > 0
};
COMMIT TRANSACTION;
