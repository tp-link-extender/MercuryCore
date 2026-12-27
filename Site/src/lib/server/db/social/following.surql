SELECT status, username, !!(<-moderation[WHERE active = true]) AS moderated
FROM array::distinct($id->follows->user)
WHERE fn::userVisible(id, $includeModerated)
ORDER BY username ASC
LIMIT $pageSize START $offset;

count(SELECT VALUE id FROM array::distinct($id->follows->user)
WHERE fn::userVisible(id, $includeModerated));
