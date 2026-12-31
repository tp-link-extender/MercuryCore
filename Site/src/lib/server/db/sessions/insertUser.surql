SELECT VALUE record::id(id) FROM $sess<-hasSession<-user
WHERE $sess.expires > time::now() AND !(id<-moderation[WHERE active]);
