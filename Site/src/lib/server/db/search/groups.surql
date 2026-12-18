SELECT
	record::id(id) AS id,
	name,
	count(array::distinct(<-member<-user[WHERE $includeModerated OR !(<-moderation[WHERE active = true])])) AS memberCount
FROM group WHERE fn::search(name, $query)
LIMIT 100;
