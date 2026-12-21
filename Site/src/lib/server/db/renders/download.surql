SELECT downloadTicket FROM $render
WHERE type = "Place" AND relativeId = $placeId
	AND status IN ["Pending", "Rendering"] AND created + 2m > time::now();
