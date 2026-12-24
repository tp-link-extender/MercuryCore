SELECT
	name,
	fn::currentContent($this.description) AS description,
	privateServer,
	IF privateServer AND $viewer {
		!!(SELECT 1 FROM $viewer->playing
			WHERE out = $place AND active
			LIMIT 1)
	} ELSE {
		false
	} AS playing
FROM $place WHERE !deleted;
