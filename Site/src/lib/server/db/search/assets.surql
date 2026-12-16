SELECT record::id(id) AS id, name, price FROM asset
WHERE fn::search(name, $query) AND visibility = "Visible" AND type IN [2, 8, 11, 12, 17, 18, 19, 32]
	AND record::id(id) NOT IN $packageItems
LIMIT 100;
