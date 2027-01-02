SELECT
	claimed IS NOT NONE AS claimed,
	admitted IS NONE AS unused,
	claimed > time::now() - 120s AS fresh,
	record::id(in) AS userId,
	record::id(out) AS placeId,
	in.username AS username
FROM $playing;
