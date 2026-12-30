# A ticket counts once, only after admission. Both reads share a snapshot when sessions move to history.
{
	LET $past = SELECT count() AS visits FROM playHistory WHERE place = $place AND joined IS NOT NONE GROUP ALL;
	LET $current = SELECT in AS user, joined, ping FROM $place<-playing WHERE joined IS NOT NONE;
	LET $friends = array::distinct(array::concat($user->friends->user, $user<-friends<-user));
	LET $pastFriends = SELECT user FROM playHistory
		WHERE place = $place AND joined IS NOT NONE AND user IN $friends GROUP BY user;
	LET $played = array::distinct(array::concat($pastFriends.user, $current.user));
	LET $visible = SELECT username FROM $friends WHERE id IN $played AND fn::userVisible(id, false) ORDER BY username;
	LET $mine = SELECT joined, ping FROM playHistory WHERE user = $user AND place = $place AND joined IS NOT NONE AND ping > $since;
	LET $plays = array::concat($mine, $current[WHERE user = $user AND ping > $since]);
	LET $milliseconds = $plays.map(|$play| duration::millis($play.ping - time::max([$play.joined, $since])));
	RETURN {
		visits: ($past[0].visits ?? 0) + count($current),
		friendCount: count($visible),
		friends: $visible[0..3],
		minutes: math::floor(math::sum($milliseconds) / 60000)
	};
};
