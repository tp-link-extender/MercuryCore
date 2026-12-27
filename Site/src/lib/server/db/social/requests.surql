SELECT status, username, !!(<-moderation[WHERE active = true]) AS moderated
FROM array::distinct($user<-request<-user)
WHERE fn::userVisible(id, $includeModerated)
ORDER BY username ASC
LIMIT $pageSize START $offset;
