SELECT status, username, !!(<-moderation[WHERE active = true]) AS moderated
FROM array::distinct($user<-request<-user)
WHERE $includeModerated OR !(<-moderation[WHERE active = true])
ORDER BY username ASC
LIMIT $pageSize START $offset;
