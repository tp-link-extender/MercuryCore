count(SELECT VALUE id FROM array::distinct($user<-request<-user)
WHERE fn::userVisible(id, $includeModerated));
