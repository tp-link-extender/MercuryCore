SELECT VALUE downloadHash FROM $render
WHERE type = $renderType AND relativeId = $assetId AND (fileVersion ?? NULL) = $fileVersion
	AND status IN ["Pending", "Rendering"] AND expires > time::now();
