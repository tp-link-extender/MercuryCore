LET $targets = IF $limitedIds = NULL {
	type::table("asset")
} ELSE {
	$limitedIds.map(|$id| type::record("asset", $id))
};

RETURN (SELECT VALUE count() FROM $targets
	WHERE visibility = "Visible" AND type = $type
		AND ($offsale OR $resalePrices[<string>record::id(id)] != NONE OR (forSale AND record::id(id) NOT IN $closedIds))
		AND ($resalePrices[<string>record::id(id)] ?? price) >= $from AND ($resalePrices[<string>record::id(id)] ?? price) <= $to
		AND record::id(id) NOT IN $packageItems
		AND ($search = "" OR fn::search(name, $search))
	GROUP ALL)[0] ?? 0;

SELECT name, fileVersion, ($resalePrices[<string>record::id(id)] ?? price) AS price, forSale, record::id(id) AS id,
	IF $sort = "recent" THEN created ELSE IF $sort = "highest" THEN ($resalePrices[<string>record::id(id)] ?? price) ELSE -($resalePrices[<string>record::id(id)] ?? price) END AS sortKey
	OMIT sortKey
	FROM $targets
	WHERE visibility = "Visible" AND type = $type
		AND ($offsale OR $resalePrices[<string>record::id(id)] != NONE OR (forSale AND record::id(id) NOT IN $closedIds))
		AND ($resalePrices[<string>record::id(id)] ?? price) >= $from AND ($resalePrices[<string>record::id(id)] ?? price) <= $to
		AND record::id(id) NOT IN $packageItems
		AND ($search = "" OR fn::search(name, $search))
	ORDER BY sortKey DESC, name, id
	LIMIT $limit START $offset;
