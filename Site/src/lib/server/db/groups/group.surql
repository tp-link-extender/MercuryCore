SELECT
	record::id(id) AS id,
	name,
	count(array::distinct(<-member<-user[WHERE $includeModerated OR !(<-moderation[WHERE active = true])])) AS memberCount,
	$user IN <-member<-user.id AS in
FROM $group;
