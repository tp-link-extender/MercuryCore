SELECT record::id(id) AS id, name, items, colours, time::millis(updated) AS version
FROM outfit WHERE owner = $user ORDER BY version DESC;
