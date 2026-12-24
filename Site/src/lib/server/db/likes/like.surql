BEGIN TRANSACTION;
DELETE $user->dislikes WHERE out = $thing;
IF $user NOT IN $thing<-likes<-user {
	# The same id each time, so that likes sent at the same moment conflict rather than each counting
	LET $vote = type::record("likes", string::concat(record::id($user), "-", <string> $thing));
	RELATE $user->$vote->$thing;
};
COMMIT TRANSACTION;
