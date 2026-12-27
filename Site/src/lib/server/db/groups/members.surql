SELECT
	name,
	count(array::distinct(<-member<-user[WHERE fn::userVisible(id, $includeModerated)])) AS memberCount,
	(SELECT status, username, !!(<-moderation[WHERE active = true]) AS moderated
	FROM array::distinct($parent<-member<-user)
	WHERE fn::userVisible(id, $includeModerated)
	LIMIT 500) AS members
FROM $group;
