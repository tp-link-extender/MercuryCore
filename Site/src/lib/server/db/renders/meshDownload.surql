SELECT VALUE downloadHash FROM $render
WHERE type = "Mesh" AND relativeId = $assetId AND fileVersion = $fileVersion
	AND status IN ["Pending", "Rendering"] AND expires > time::now();
