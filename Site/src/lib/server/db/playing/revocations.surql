SELECT record::id(id) AS session, placeId, connection, launchHash, created FROM playRevocation ORDER BY created LIMIT 64;
