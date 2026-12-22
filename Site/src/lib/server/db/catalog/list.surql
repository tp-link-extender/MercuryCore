LET $targets = IF $limitedIds = NULL {
	type::table("asset")
} ELSE {
	$limitedIds.map(|$id| type::record("asset", $id))
};

RETURN (SELECT VALUE count() FROM $targets
	WHERE visibility = "Visible" AND type = $type
		AND (forSale OR $offsale)
		AND price >= $from AND price <= $to
		AND record::id(id) NOT IN $packageItems
		AND ($search = "" OR fn::search(name, $search))
	GROUP ALL)[0] ?? 0;

SELECT name, fileVersion, price, forSale, record::id(id) AS id,
	IF $descending THEN -price ELSE price END AS sortPrice
	FROM $targets
	WHERE visibility = "Visible" AND type = $type
		AND (forSale OR $offsale)
		AND price >= $from AND price <= $to
		AND record::id(id) NOT IN $packageItems
		AND ($search = "" OR fn::search(name, $search))
	ORDER BY sortPrice, name, id
	LIMIT $limit START $offset;
