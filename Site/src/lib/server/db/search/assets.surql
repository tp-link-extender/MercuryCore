SELECT record::id(id) AS id, name, price, forSale FROM asset
WHERE visibility = "Visible" AND type IN $types AND fn::search(name, $query)
	AND (!$library OR forSale)
	AND record::id(id) NOT IN $packageItems
LIMIT 100;
