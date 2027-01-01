# Only the fields the profile page shows, which its template reads
SELECT
	record::id(id) AS id,
	username,
	avatarRender,
	avatarModel,
	permissionLevel,
	status,
	id IN (SELECT VALUE out FROM moderation WHERE active = true) AS moderated,
	IF $user.permissionLevel >= 3 {
		(SELECT
			in.username AS moderator,
			note,
			time,
			timeEnds,
			type
		FROM $parent<-moderation
		WHERE active = true
		ORDER BY time DESC
		LIMIT 1)[0]
	} AS moderation,
	fn::currentContent($this.description) AS description,
	created,
	profileLayout,
	profileBanner,
	IF bannerPlace IS NOT NONE AND bannerPlace.deleted = false AND bannerPlace.privateServer = false {
		{ id: record::id(bannerPlace), name: bannerPlace.name }
	} AS bannerPlace,
	id = $user AND pendingBanner IS NOT NONE AS bannerPending,
	IF id = $user OR $user IN <->friends<->user OR $user IN <-follows<-user {
		(SELECT text, song, expires FROM type::record("profileNote", record::id($parent.id))
			WHERE expires > time::now())[0]
	} AS note,
	(SELECT username, status, !!(<-moderation[WHERE active = true]) AS moderated FROM array::distinct(array::concat($parent->friends->user, $parent<-friends<-user))
		WHERE fn::userVisible(id, $includeModerated) ORDER BY username LIMIT 10) AS friendPreview,

	count(SELECT VALUE id FROM array::distinct(array::concat($parent->friends->user, $parent<-friends<-user))
		WHERE fn::userVisible(id, $includeModerated)) AS friendCount,
	count(SELECT VALUE id FROM array::distinct($parent<-follows<-user)
		WHERE fn::userVisible(id, $includeModerated)) AS followerCount,
	count(SELECT VALUE id FROM array::distinct($parent->follows->user)
		WHERE fn::userVisible(id, $includeModerated)) AS followingCount,

	$user IN <->friends<->user AS friends,
	$user IN <-follows<-user AS following,
	$user IN ->follows->user AS follower,
	$user IN ->request->user AS incomingRequest,
	$user IN <-request<-user AS outgoingRequest,

	(SELECT
		record::id(id) AS id,
		name,
		count(array::distinct(<-member<-user[WHERE fn::userVisible(id, $includeModerated)])) AS memberCount
	FROM $parent->member->group) AS groups
FROM user WHERE usernameLower = string::lowercase($username)
AND (fn::userVisible(id, $includeModerated) OR ($accounts = true AND $user.permissionLevel >= 4));
