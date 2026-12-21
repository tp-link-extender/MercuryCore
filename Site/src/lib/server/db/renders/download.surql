SELECT VALUE downloadHash FROM $render
WHERE type = "Place" AND relativeId = $placeId
	AND status IN ["Pending", "Rendering"] AND expires > time::now();
