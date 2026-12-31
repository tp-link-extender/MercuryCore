BEGIN TRANSACTION;
RETURN IF $asset.pendingSale.editId != ($editId ?? NONE) {
	"conflict"
} ELSE {
	LET $og = (SELECT name, originalPrice ?? price AS originalPrice, fn::currentContent($this.description) AS description FROM ONLY $asset);
	LET $changed = $og.name != $name OR $og.description != $description;

	UPDATE $asset MERGE {
		name: $name,
		forSale: pendingSale.listed ?? $forSale ?? forSale,
		pendingSale: NONE,
		price: $price,
		originalPrice: $og.originalPrice,
	};

	IF $og.description != $description {
		UPDATE $asset SET description += {
			text: $description ?? "",
		};
	};

	IF $changed {
		UPDATE $asset SET reviewToken = rand::id();
		# A texture is reviewed as part of its item
		UPDATE $asset<-imageAsset<-asset SET reviewToken = rand::id();
	};

	# A changed name or description goes back to review, like a reupload, unless staff made the change
	IF $changed AND $review {
		UPDATE $asset SET visibility = "Pending" WHERE visibility = "Visible";
	};

	$changed
};
COMMIT TRANSACTION;
