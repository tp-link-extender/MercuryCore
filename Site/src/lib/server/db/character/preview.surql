SELECT bodyColours,
	(SELECT record::id(out) AS id, out.type AS type, out.fileVersion AS fileVersion, out.reviewToken AS reviewToken, time, id AS relation
	 FROM $user->wearing WHERE out.visibility = "Visible" ORDER BY time ASC, relation ASC) AS worn
FROM $user;
