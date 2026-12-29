LET $matches = SELECT username, status, true AS friend,
	string::len(string::split(usernameLower, $term)[0]) AS position,
	string::len(usernameLower) AS length
	OMIT position, length
	FROM array::distinct(array::concat($viewer->friends->user, $viewer<-friends<-user))
	WHERE string::contains(usernameLower, $term) AND fn::userVisible(id, false)
	ORDER BY position, length, username LIMIT 4;

IF array::len($matches) > 0 {
	RETURN $matches;
} ELSE {
	RETURN (SELECT username, status, false AS friend,
		string::len(string::split(usernameLower, $term)[0]) AS position,
		string::len(usernameLower) AS length
		OMIT position, length
		FROM user
		WHERE username @@ $term AND fn::userVisible(id, false)
		ORDER BY position, length, username LIMIT 1);
};
