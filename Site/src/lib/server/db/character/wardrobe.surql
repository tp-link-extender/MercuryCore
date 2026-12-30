SELECT record::id(id) AS id, name, type, fileVersion
FROM $assets
WHERE type IN $allowedTypes
	AND (visibility = "Visible" OR $user IN <-wearing<-user)
ORDER BY id DESC;
