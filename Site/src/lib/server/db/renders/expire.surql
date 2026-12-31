UPDATE render SET status = "Error", downloadHash = NONE, expires = NONE
WHERE (type IN ["Place", "Model"] OR (type = "Mesh" AND fileVersion IS NOT NONE)) AND status IN ["Pending", "Rendering"]
	AND (expires IS NONE OR expires <= time::now()) RETURN NONE;
