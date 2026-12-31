# Pause purchases until Economy has confirmed the sale state and the matching price is published.
UPDATE $asset SET pendingSale = $pending, pendingSale.listed = forSale, forSale = false
	WHERE pendingSale = NONE
	RETURN VALUE pendingSale.editId;
