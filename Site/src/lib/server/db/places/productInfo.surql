SELECT
	name,
	fn::currentContent($this.description) AS description,
	privateServer,
	count(SELECT 1 FROM $parent<-playing
		WHERE in = $viewer AND claimed IS NOT NONE AND created > time::now() - 1d AND ping > time::now() - 35s) > 0 AS playing
FROM $place WHERE !deleted;
