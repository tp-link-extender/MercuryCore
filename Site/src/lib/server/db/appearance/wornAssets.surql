SELECT (
	SELECT VALUE record::id(id) FROM $this->wearing->asset
	WHERE type != $gear OR $playing IS NULL
		OR ($playing.in = $parent.id AND $playing.claimed IS NOT NONE AND $playing.out.gearsEnabled = true)
) AS wearing FROM user WHERE usernameLower = string::lowercase($username);
