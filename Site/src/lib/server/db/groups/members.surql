SELECT
	name,
	count(array::distinct(<-member<-user[WHERE $includeModerated OR !(<-moderation[WHERE active = true])])) AS memberCount,
	(SELECT status, username, !!(<-moderation[WHERE active = true]) AS moderated
	FROM array::distinct($parent<-member<-user)
	WHERE $includeModerated OR !(<-moderation[WHERE active = true])) AS members
FROM $group
LIMIT 500;
