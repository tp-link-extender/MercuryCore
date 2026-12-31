UPDATE $asset SET forSale = pendingSale.listed, pendingSale = NONE
	WHERE pendingSale.editId = $editId;
