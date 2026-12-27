SELECT
	record::id(id) AS id,
	name,
	count(array::distinct(<-member<-user[WHERE fn::userVisible(id, $includeModerated)])) AS memberCount,
	$user IN <-member<-user.id AS in
FROM $group;
