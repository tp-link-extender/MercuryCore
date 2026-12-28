count(SELECT 1 FROM user WHERE pendingBanner IS NOT NONE);

SELECT record::id(id) AS id, pendingBanner AS version, bannerSubmitted,
	IF fn::userVisible(id, true) { username } AS uploader
OMIT bannerSubmitted
FROM user WHERE pendingBanner IS NOT NONE
ORDER BY bannerSubmitted ASC, id ASC LIMIT $limit START $offset;
