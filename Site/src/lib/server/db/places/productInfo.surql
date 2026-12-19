SELECT
	name,
	fn::currentContent($this.description) AS description,
	privateServer,
	IF privateServer AND $viewer {
		!!(SELECT 1 FROM $viewer->playing
			WHERE out = $place AND claimed IS NOT NONE
			AND created > time::now() - 1d AND ping > time::now() - 35s
			LIMIT 1)
	} ELSE {
		false
	} AS playing
FROM $place WHERE !deleted;
