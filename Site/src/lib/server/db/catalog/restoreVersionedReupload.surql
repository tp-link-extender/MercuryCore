BEGIN TRANSACTION;
LET $matched = UPDATE $asset SET fileVersion = $version ?? NONE, visibility = $visibility
	WHERE type = $assetType AND visibility = $expectedVisibility AND fileVersion = $expectedVersion
	RETURN BEFORE;
RETURN array::len($matched) > 0;
COMMIT TRANSACTION;
