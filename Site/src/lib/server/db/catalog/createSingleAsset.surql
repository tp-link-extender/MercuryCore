BEGIN TRANSACTION;
LET $asset = CREATE ONLY asset CONTENT {
	fileVersion: $version ?? NONE,
	id: $id,
	description: [{
		text: $description ?? "",
	}],
	name: $name,
	price: $price,
	type: $assetType,
	visibility: $visibility,
};

RETURN $asset != NONE;
COMMIT TRANSACTION;
