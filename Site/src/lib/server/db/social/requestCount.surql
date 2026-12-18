count(SELECT VALUE id FROM array::distinct($user<-request<-user)
WHERE $includeModerated OR !(<-moderation[WHERE active = true]));
