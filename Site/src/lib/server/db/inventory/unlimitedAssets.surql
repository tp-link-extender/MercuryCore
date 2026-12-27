SELECT record::id(id) AS id, name, fileVersion FROM asset
WHERE id IN $ids AND type = $type AND ($own OR visibility = "Visible");
