BEGIN TRANSACTION;
LET $issued = UPDATE $playing SET configured = time::now()
	WHERE configured IS NONE AND claimed > time::now() - 120s AND admitted IS NOT NONE AND active
		AND engine = $year AND out.clientVersion = $year AND out.storeLaunch != NONE
		AND profileLaunch = crypto::sha256(out.storeLaunch) AND !(in<-moderation[WHERE active])
		AND fn::canJoinPlace(id, mobile ?? false)
	RETURN VALUE id;
IF array::len($issued) = 1 {
	SELECT record::id(id) AS session, clientPort,
		{ id: record::id(out) } AS place,
		{ id: record::id(in), username: in.username, permissionLevel: in.permissionLevel } AS user
	FROM ONLY $playing
};
COMMIT TRANSACTION;
