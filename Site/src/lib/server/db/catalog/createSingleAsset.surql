BEGIN TRANSACTION;
LET $asset = CREATE ONLY asset CONTENT {
	fileVersion: $version ?? NONE,
	id: $id,
	description: [{
		text: $description ?? "",
	}],
	forSale: $forSale ?? true,
	name: $name,
	price: $price,
	originalPrice: $price,
	publicationKey: $publicationKey ?? NONE,
	publicationHash: $publicationHash ?? NONE,
	type: $assetType,
	visibility: $visibility,
};

RETURN $asset != NONE;
COMMIT TRANSACTION;
