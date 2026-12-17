SELECT
	claimed IS NOT NONE AS claimed,
	joined IS NONE AS unused,
	created > time::now() - 1h AS fresh,
	record::id(in) AS userId,
	record::id(out) AS placeId,
	in.username AS username
FROM ONLY $playing;
