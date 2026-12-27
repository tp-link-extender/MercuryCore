# Creates a package asset record and the asset records for everything inside it.
# Ownership resolution lives in the Economy service, so there are no relation writes here.

BEGIN TRANSACTION;
LET $package = CREATE ONLY asset CONTENT {
	id: $id,
	description: [{
		text: $description ?? "",
	}],
	forSale: $forSale ?? true,
	name: $name,
	price: $price,
	type: 32, # package
	visibility: "Visible",
};

INSERT INTO asset $childRows;

# Lets the caller check that the package was actually created
RETURN $package != NONE;
COMMIT TRANSACTION;
