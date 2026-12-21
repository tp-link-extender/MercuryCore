UPDATE render SET status = "Error", downloadHash = NONE, expires = NONE
WHERE type = "Place" AND status IN ["Pending", "Rendering"]
	AND (expires IS NONE OR expires <= time::now()) RETURN NONE;
