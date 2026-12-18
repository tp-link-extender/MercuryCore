# You could start with five or six queries, or ~just one~

# Only the fields the profile page shows, which its template reads
SELECT
	record::id(id) AS id,
	username,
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
	(SELECT
		created,
		fn::currentContent($this.content) AS content
	FROM $parent->createdComment->comment
	ORDER BY created DESC, id DESC
	LIMIT 40) AS comments,

	count(SELECT VALUE id FROM array::distinct(array::concat($parent->friends->user, $parent<-friends<-user))
		WHERE $includeModerated OR !(<-moderation[WHERE active = true])) AS friendCount,
	count(SELECT VALUE id FROM array::distinct($parent<-follows<-user)
		WHERE $includeModerated OR !(<-moderation[WHERE active = true])) AS followerCount,
	count(SELECT VALUE id FROM array::distinct($parent->follows->user)
		WHERE $includeModerated OR !(<-moderation[WHERE active = true])) AS followingCount,

	$user IN <->friends<->user AS friends,
	$user IN <-follows<-user AS following,
	$user IN ->follows->user AS follower,
	$user IN ->request->user AS incomingRequest,
	$user IN <-request<-user AS outgoingRequest,

	(SELECT
		record::id(id) AS id,
		name,
		count(array::distinct(<-member<-user[WHERE $includeModerated OR !(<-moderation[WHERE active = true])])) AS memberCount
	FROM $parent->member->group) AS groups
FROM user WHERE usernameLower = string::lowercase($username)
AND ($includeModerated OR id NOT IN (SELECT VALUE out FROM moderation WHERE active = true));
