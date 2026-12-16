BEGIN TRANSACTION;
LET $asset = CREATE ONLY asset CONTENT {
	id: $id,
	description: [{
		text: $description ?? "",
	}],
	name: $name,
	price: $price,
	type: $assetType,
	visibility: "Visible", # admin, immediately visible
};

# Lets the caller check that the asset was actually created
RETURN $asset != NONE;
COMMIT TRANSACTION;
