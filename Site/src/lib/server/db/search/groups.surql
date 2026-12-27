SELECT
	record::id(id) AS id,
	name,
	count(array::distinct(<-member<-user[WHERE fn::userVisible(id, $includeModerated)])) AS memberCount
FROM group WHERE fn::search(name, $query)
LIMIT 100;
