SELECT record::id(id) AS id, name, type, originalPrice ?? price AS originalPrice FROM $assets WHERE visibility = "Visible";
