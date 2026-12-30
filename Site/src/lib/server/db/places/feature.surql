BEGIN TRANSACTION;
LET $matched = UPDATE $place SET featured = $featured
	WHERE $admin.permissionLevel = 5 AND !deleted AND !privateServer AND featured != $featured
	RETURN BEFORE;
IF array::len($matched) {
	fn::auditLog("Administration", $note, $admin);
};
RETURN array::len($matched) > 0;
COMMIT TRANSACTION;
