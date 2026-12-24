BEGIN TRANSACTION;
DELETE $user->likes WHERE out = $thing;
IF $user NOT IN $thing<-dislikes<-user {
	# The same id each time, so that dislikes sent at the same moment conflict rather than each counting
	LET $vote = type::record("dislikes", string::concat(record::id($user), "-", <string> $thing));
	RELATE $user->$vote->$thing;
};
COMMIT TRANSACTION;
