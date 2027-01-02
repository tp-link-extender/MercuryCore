# Overwrites are needed to ensure that the schema is correct when changing in dev mode/on deployment
# The namespace and database are defined by the database setup (dbSetup.ts), as the Site's user can't define them

DEFINE TABLE OVERWRITE asset SCHEMAFULL TYPE NORMAL;
	# privileged assets are 8 digits, user-uploaded assets are 9 (max is 2^31-1 = 2147483647 (usually), we need numeric ids for reasons... eugh)
	DEFINE FIELD OVERWRITE id ON asset TYPE int;
	DEFINE FIELD OVERWRITE fileVersion ON asset TYPE option<string>;
	DEFINE FIELD OVERWRITE publicationKey ON asset TYPE option<string>;
	DEFINE FIELD OVERWRITE publicationHash ON asset TYPE option<string>;
	DEFINE FIELD OVERWRITE created ON asset TYPE datetime DEFAULT ALWAYS time::now();
	DEFINE FIELD OVERWRITE description ON asset TYPE array<object> DEFAULT ALWAYS [];
		DEFINE FIELD OVERWRITE description.*.text ON asset TYPE string;
		DEFINE FIELD OVERWRITE description.*.updated ON asset TYPE datetime DEFAULT ALWAYS time::now();
	DEFINE FIELD OVERWRITE forSale ON asset TYPE bool DEFAULT true;
	DEFINE FIELD OVERWRITE name ON asset TYPE string;
	DEFINE FIELD OVERWRITE price ON asset TYPE int DEFAULT 0;
	DEFINE FIELD OVERWRITE originalPrice ON asset TYPE option<int>;
	DEFINE FIELD OVERWRITE pendingSale ON asset TYPE option<object> FLEXIBLE;
	# Regenerated with every change a reviewer has to see, so a decision only applies to what they were shown. Assets which have not changed since before this field existed have none
	DEFINE FIELD OVERWRITE reviewToken ON asset TYPE option<string>;
	DEFINE FIELD OVERWRITE type ON asset TYPE int;
	DEFINE FIELD OVERWRITE updated ON asset TYPE datetime DEFAULT ALWAYS time::now();
	DEFINE FIELD OVERWRITE visibility ON asset TYPE string DEFAULT "Pending";
	DEFINE INDEX IF NOT EXISTS catalogBrowse ON asset FIELDS type, visibility, price;
	DEFINE INDEX IF NOT EXISTS assetPublicationI ON asset FIELDS publicationKey UNIQUE;

DEFINE TABLE OVERWRITE auditLog SCHEMAFULL TYPE NORMAL;
	DEFINE FIELD OVERWRITE id ON auditLog TYPE string;
	DEFINE FIELD OVERWRITE action ON auditLog TYPE string;
	DEFINE FIELD OVERWRITE created ON auditLog TYPE datetime DEFAULT ALWAYS time::now();
	DEFINE FIELD OVERWRITE note ON auditLog TYPE string;
	DEFINE FIELD OVERWRITE user ON auditLog TYPE record<user>;

DEFINE TABLE OVERWRITE playerProfile SCHEMAFULL TYPE NORMAL;
	# The key is [place ID, Mercury account ID]. Session is a digest, never a ticket.
	DEFINE FIELD OVERWRITE id ON playerProfile TYPE array;
	DEFINE FIELD OVERWRITE xml ON playerProfile TYPE string;
	DEFINE FIELD OVERWRITE session ON playerProfile TYPE string;
	DEFINE FIELD OVERWRITE joined ON playerProfile TYPE datetime;
	DEFINE FIELD OVERWRITE player ON playerProfile TYPE int;
	DEFINE FIELD OVERWRITE sequence ON playerProfile TYPE int;

# Temporary ownership and ordering survive clears without consuming profile quota.
DEFINE TABLE OVERWRITE profileLease SCHEMAFULL TYPE NORMAL;
	DEFINE FIELD OVERWRITE id ON profileLease TYPE array;
	DEFINE FIELD OVERWRITE session ON profileLease TYPE string;
	DEFINE FIELD OVERWRITE joined ON profileLease TYPE datetime;
	DEFINE FIELD OVERWRITE player ON profileLease TYPE int;
	DEFINE FIELD OVERWRITE sequence ON profileLease TYPE int;

DEFINE TABLE OVERWRITE dataStoreEntry SCHEMAFULL TYPE NORMAL;
	# The record ID is [place ID, kind, scope, store name, entry key].
	DEFINE FIELD OVERWRITE id ON dataStoreEntry TYPE array;
	DEFINE FIELD OVERWRITE serialised ON dataStoreEntry TYPE string;
	DEFINE FIELD OVERWRITE score ON dataStoreEntry TYPE option<int>;
	DEFINE FIELD OVERWRITE board ON dataStoreEntry TYPE option<string>;
	DEFINE INDEX IF NOT EXISTS orderedScores ON dataStoreEntry FIELDS board, score;
	DEFINE FIELD OVERWRITE updated ON dataStoreEntry TYPE datetime VALUE time::now();

DEFINE TABLE OVERWRITE banner SCHEMAFULL TYPE NORMAL;
	DEFINE FIELD OVERWRITE id ON banner TYPE string;
	DEFINE FIELD OVERWRITE active ON banner TYPE bool DEFAULT ALWAYS true;
	DEFINE FIELD OVERWRITE bgColour ON banner TYPE string;
	DEFINE FIELD OVERWRITE body ON banner TYPE string;
	DEFINE FIELD OVERWRITE created ON banner TYPE datetime DEFAULT ALWAYS time::now();
	DEFINE FIELD OVERWRITE creator ON banner TYPE record<user>;
	DEFINE FIELD OVERWRITE deleted ON banner TYPE bool;
	DEFINE FIELD OVERWRITE textLight ON banner TYPE bool;

DEFINE TABLE OVERWRITE comment SCHEMAFULL TYPE NORMAL;
	DEFINE FIELD OVERWRITE id ON comment TYPE string;
	DEFINE FIELD OVERWRITE author ON comment COMPUTED
		(SELECT status, username FROM $this<-createdComment<-user)[0];
	DEFINE FIELD OVERWRITE content ON comment TYPE array<object> DEFAULT ALWAYS [];
		DEFINE FIELD OVERWRITE content.*.text ON comment TYPE string;
		DEFINE FIELD OVERWRITE content.*.updated ON comment TYPE datetime DEFAULT ALWAYS time::now();
	DEFINE FIELD OVERWRITE created ON comment TYPE datetime DEFAULT ALWAYS time::now();
	DEFINE FIELD OVERWRITE dislikes ON comment COMPUTED
		($user IN $this<-dislikes<-user.id);
	DEFINE FIELD OVERWRITE likes ON comment COMPUTED
		($user IN $this<-likes<-user.id);
	DEFINE FIELD OVERWRITE pinned ON comment TYPE bool DEFAULT ALWAYS false;
	DEFINE FIELD OVERWRITE score ON comment COMPUTED
		count(<-likes) - count(<-dislikes);
	DEFINE FIELD OVERWRITE type ON comment TYPE array;
		# ["status"] -> status post
		# ["status", "{status id}"] -> status post comment
		# ["forum", "{category id}"] -> forum post
		# ["forum", "{category id}", "{post id}"] -> forum post comment
		# ["asset", "{asset id}"] -> asset comment
		# ["asset", "{asset id}", "{comment id}"] -> asset comment comment
	DEFINE FIELD OVERWRITE visibility ON comment TYPE string DEFAULT "Visible";

DEFINE TABLE OVERWRITE commentLink SCHEMAFULL TYPE RELATION FROM comment TO comment ENFORCED;
	DEFINE FIELD OVERWRITE id ON commentLink TYPE string;

DEFINE TABLE OVERWRITE createdComment SCHEMAFULL TYPE RELATION FROM user TO comment ENFORCED;
	DEFINE FIELD OVERWRITE id ON createdComment TYPE string;
	# Only top-level statuses are indexed by author for Home. Visibility is checked when reading, so moderation takes effect immediately.
	DEFINE FIELD IF NOT EXISTS statusAuthor ON createdComment TYPE option<record<user>>
		VALUE IF out.type = ["status"] { in } ELSE { NONE };
	# Backfill existing statuses once, before building the index in a separate transaction.
	IF (INFO FOR TABLE createdComment).indexes.statusByAuthor IS NONE {
		UPDATE createdComment SET statusAuthor = in WHERE out.type = ["status"] RETURN NONE;
	};
	DEFINE INDEX IF NOT EXISTS statusByAuthor ON createdComment FIELDS statusAuthor;

DEFINE TABLE OVERWRITE dislikes SCHEMAFULL TYPE RELATION FROM user TO asset | comment | place ENFORCED;
	DEFINE FIELD OVERWRITE id ON dislikes TYPE string;
	DEFINE FIELD OVERWRITE created ON dislikes TYPE datetime DEFAULT ALWAYS time::now();

DEFINE TABLE OVERWRITE follows SCHEMAFULL TYPE RELATION FROM user TO user ENFORCED;
	DEFINE FIELD OVERWRITE id ON follows TYPE string;
	DEFINE FIELD OVERWRITE notification ON follows TYPE option<record<notification>>;
	DEFINE FIELD OVERWRITE created ON follows TYPE datetime DEFAULT ALWAYS time::now();

DEFINE TABLE OVERWRITE forumCategory SCHEMAFULL TYPE NORMAL;
	DEFINE FIELD OVERWRITE id ON forumCategory TYPE string;
	DEFINE FIELD OVERWRITE created ON forumCategory TYPE datetime DEFAULT ALWAYS time::now();
	DEFINE FIELD OVERWRITE description ON forumCategory TYPE string;
	DEFINE FIELD OVERWRITE name ON forumCategory TYPE string;

DEFINE TABLE OVERWRITE friends SCHEMAFULL TYPE RELATION FROM user TO user ENFORCED;
	DEFINE FIELD OVERWRITE id ON friends TYPE string;
	DEFINE FIELD OVERWRITE notification ON friends TYPE option<record<notification>>;
	DEFINE FIELD OVERWRITE created ON friends TYPE datetime DEFAULT ALWAYS time::now();

DEFINE TABLE OVERWRITE group SCHEMAFULL TYPE NORMAL;
	DEFINE FIELD OVERWRITE id ON group TYPE string;
	DEFINE FIELD OVERWRITE created ON group TYPE datetime DEFAULT ALWAYS time::now();
	DEFINE FIELD OVERWRITE name ON group TYPE string;

DEFINE TABLE OVERWRITE hasSession SCHEMAFULL TYPE RELATION FROM user TO session ENFORCED;
	DEFINE FIELD OVERWRITE id ON hasSession TYPE string;

DEFINE TABLE OVERWRITE imageAsset SCHEMAFULL TYPE RELATION FROM asset TO asset ENFORCED;
	DEFINE FIELD OVERWRITE id ON imageAsset TYPE string;

DEFINE TABLE OVERWRITE likes SCHEMAFULL TYPE RELATION FROM user TO asset | comment | place ENFORCED;
	DEFINE FIELD OVERWRITE id ON likes TYPE string;
	DEFINE FIELD OVERWRITE created ON likes TYPE datetime DEFAULT ALWAYS time::now();

DEFINE TABLE OVERWRITE member SCHEMAFULL TYPE RELATION FROM user TO group ENFORCED;
	DEFINE FIELD OVERWRITE id ON member TYPE string;
	DEFINE FIELD OVERWRITE created ON member TYPE datetime DEFAULT ALWAYS time::now();

DEFINE TABLE OVERWRITE moderation SCHEMAFULL TYPE RELATION FROM user TO user ENFORCED;
	DEFINE FIELD OVERWRITE id ON moderation TYPE string;
	DEFINE FIELD OVERWRITE active ON moderation TYPE bool;
	DEFINE FIELD OVERWRITE note ON moderation TYPE string;
	DEFINE FIELD OVERWRITE time ON moderation TYPE datetime DEFAULT ALWAYS time::now();
	DEFINE FIELD OVERWRITE timeEnds ON moderation TYPE datetime;
	DEFINE FIELD OVERWRITE type ON moderation TYPE string;

DEFINE TABLE OVERWRITE notification SCHEMAFULL TYPE RELATION FROM user TO user ENFORCED;
	DEFINE FIELD OVERWRITE id ON notification TYPE string;
	DEFINE FIELD OVERWRITE created ON notification TYPE datetime DEFAULT ALWAYS time::now();
	# The English sentence saved by older versions of the Site, only shown if a notification can't be translated
	DEFINE FIELD OVERWRITE note ON notification TYPE option<string>;
	# The quoted comment or item name, which the sentence is built around when it's shown
	DEFINE FIELD OVERWRITE detail ON notification TYPE option<string>;
	DEFINE FIELD OVERWRITE read ON notification TYPE bool;
	DEFINE FIELD OVERWRITE relativeId ON notification TYPE string;
	DEFINE FIELD OVERWRITE type ON notification TYPE string;
	DEFINE INDEX IF NOT EXISTS notificationRecipientCreated ON notification FIELDS out, created;
	DEFINE INDEX IF NOT EXISTS notificationRecipientReadCreated ON notification FIELDS out, read, created;
# Early asset comments were saved with a misspelt type
UPDATE notification SET type = "AssetComment" WHERE type = "AsssetComment";
# Fill in detail from the sentences saved by older versions, which are kept in case this needs to be run differently
UPDATE notification SET detail = array::join(array::slice(string::split(note, " commented on your asset: "), 1), " commented on your asset: ")
	WHERE detail = NONE AND note != NONE AND type IN ["AssetComment"] AND string::contains(note, " commented on your asset: ");
UPDATE notification SET detail = array::join(array::slice(string::split(note, " replied to your comment: "), 1), " replied to your comment: ")
	WHERE detail = NONE AND note != NONE AND type IN ["AssetCommentReply", "CommentReply"] AND string::contains(note, " replied to your comment: ");
UPDATE notification SET detail = array::join(array::slice(string::split(note, " replied to your post: "), 1), " replied to your post: ")
	WHERE detail = NONE AND note != NONE AND type IN ["ForumPostReply"] AND string::contains(note, " replied to your post: ");
UPDATE notification SET detail = array::join(array::slice(string::split(note, " replied to your reply: "), 1), " replied to your reply: ")
	WHERE detail = NONE AND note != NONE AND type IN ["ForumReplyReply"] AND string::contains(note, " replied to your reply: ");
UPDATE notification SET detail = array::join(array::slice(string::split(note, " just purchased your item: "), 1), " just purchased your item: ")
	WHERE detail = NONE AND note != NONE AND type IN ["ItemPurchase"] AND string::contains(note, " just purchased your item: ");
UPDATE notification SET detail = array::join(array::slice(string::split(note, " just purchased your item "), 1), " just purchased your item ")
	WHERE detail = NONE AND note != NONE AND type IN ["ItemPurchase"] AND string::contains(note, " just purchased your item ");

DEFINE TABLE OVERWRITE gameRanking SCHEMAFULL TYPE NORMAL;
	DEFINE FIELD OVERWRITE positions ON gameRanking TYPE object FLEXIBLE;

BEGIN TRANSACTION;
DEFINE TABLE OVERWRITE place SCHEMAFULL TYPE NORMAL;
	DEFINE FIELD OVERWRITE id ON place TYPE int;
	DEFINE FIELD OVERWRITE created ON place TYPE datetime DEFAULT ALWAYS time::now()
		MIGRATE EXISTING ROWS AS placeCreated USING <datetime> $value FALLBACK d'1970-01-01T00:00:00Z';
	REMOVE FIELD IF EXISTS dedicated ON place;
	REMOVE FIELD IF EXISTS serverAddress ON place;
	REMOVE FIELD IF EXISTS serverPort ON place;
	REMOVE FIELD IF EXISTS serverTicket ON place;
	DEFINE FIELD OVERWRITE clientVersion ON place TYPE int DEFAULT ALWAYS 2013
		MIGRATE EXISTING ROWS AS placeClientVersion USING $value ?? 2013 FALLBACK 2013;
	DEFINE FIELD OVERWRITE deleted ON place TYPE bool DEFAULT false
		MIGRATE EXISTING ROWS AS placeDeleted USING $value ?? false FALLBACK false;
	DEFINE FIELD OVERWRITE featured ON place TYPE bool DEFAULT false
		MIGRATE EXISTING ROWS AS placeFeatured USING $value ?? false FALLBACK false;
	# SurrealDB requires migrations on the nested fields once they have been defined.
	LET $placeFields = (INFO FOR TABLE place).fields;
	IF $placeFields["description.*.text"] IS NONE AND $placeFields["description.*.updated"] IS NONE {
		DEFINE FIELD OVERWRITE description ON place TYPE array<object> DEFAULT ALWAYS []
			MIGRATE EXISTING ROWS AS placeDescription USING $value ?? [] FALLBACK [];
	} ELSE {
		DEFINE FIELD OVERWRITE description ON place TYPE array<object> DEFAULT ALWAYS [];
	};
	DEFINE FIELD OVERWRITE description.*.text ON place TYPE string
		MIGRATE EXISTING ROWS AS placeDescriptionText USING $value ?? "" FALLBACK "";
	DEFINE FIELD OVERWRITE description.*.updated ON place TYPE datetime DEFAULT ALWAYS time::now()
		MIGRATE EXISTING ROWS AS placeDescriptionUpdated USING <datetime> $value FALLBACK d'1970-01-01T00:00:00Z';
	DEFINE FIELD OVERWRITE gearsEnabled ON place TYPE bool DEFAULT false
		MIGRATE EXISTING ROWS AS placeGearsEnabled USING $value ?? false FALLBACK false;
	DEFINE FIELD OVERWRITE iconVersion ON place TYPE option<string>;
	# Written by everything that gives a player a slot, so that when 2 players take the last one at once, their transactions conflict
	DEFINE FIELD OVERWRITE lastSlotTaken ON place TYPE option<datetime>;
	DEFINE FIELD OVERWRITE maxPlayers ON place TYPE int DEFAULT 0
		MIGRATE EXISTING ROWS AS placeMaxPlayers USING $value ?? 0 FALLBACK 0;
	DEFINE FIELD OVERWRITE mobileEnabled ON place TYPE bool DEFAULT true
		MIGRATE EXISTING ROWS AS placeMobileEnabled USING $value ?? true FALLBACK true;
	DEFINE FIELD OVERWRITE name ON place TYPE string DEFAULT ""
		MIGRATE EXISTING ROWS AS placeName USING $value ?? "" FALLBACK "";
	DEFINE FIELD OVERWRITE joinsDisabled ON place TYPE option<bool>;
	DEFINE FIELD OVERWRITE privateServer ON place TYPE bool DEFAULT false
		MIGRATE EXISTING ROWS AS placePrivateServer USING $value ?? false FALLBACK false;
	DEFINE FIELD OVERWRITE privateTicket ON place TYPE string DEFAULT rand::id()
		MIGRATE EXISTING ROWS AS placePrivateTicket USING $value ?? "" FALLBACK "";
	DEFINE FIELD OVERWRITE publicationKey ON place TYPE option<string>;
	DEFINE FIELD OVERWRITE publicationHash ON place TYPE option<string>;
	DEFINE FIELD OVERWRITE runtimeTicket ON place TYPE option<string>;
	DEFINE FIELD OVERWRITE storeLaunch ON place TYPE option<string>;
	DEFINE FIELD OVERWRITE purgeToken ON place TYPE option<string>;
	DEFINE FIELD OVERWRITE purgeUntil ON place TYPE option<datetime>;
	DEFINE FIELD OVERWRITE storeKeys ON place TYPE option<int>;
	DEFINE FIELD OVERWRITE storeBytes ON place TYPE option<int>;
	DEFINE FIELD OVERWRITE storeRevision ON place TYPE option<int>;
	DEFINE FIELD OVERWRITE profileCount ON place TYPE option<int>;
	DEFINE FIELD OVERWRITE profileBytes ON place TYPE option<int>;
	DEFINE FIELD OVERWRITE customThumbnail ON place TYPE bool DEFAULT false
		MIGRATE EXISTING ROWS AS placeCustomThumbnail USING $value ?? false FALLBACK false;
	DEFINE FIELD OVERWRITE thumbnailTask ON place TYPE option<record<render>>;
	DEFINE FIELD OVERWRITE thumbnailVersion ON place TYPE option<string>;
	DEFINE FIELD OVERWRITE thumbnailVisibility ON place TYPE option<"Pending" | "Visible" | "Moderated">;
	DEFINE FIELD OVERWRITE thumbnailUploader ON place TYPE option<record<user>>;
	DEFINE FIELD OVERWRITE thumbnailSubmitted ON place TYPE option<datetime>;

	# Custom uploads made before review was introduced have no approval record.
	UPDATE place SET thumbnailVisibility = "Pending"
	WHERE customThumbnail AND thumbnailVersion IS NOT NONE AND thumbnailVisibility IS NONE RETURN NONE;
	UPDATE place SET thumbnailSubmitted = updated ?? created ?? time::now()
	WHERE thumbnailVisibility = "Pending" AND thumbnailSubmitted IS NONE RETURN NONE;
	DEFINE FIELD OVERWRITE serverPing ON place TYPE int DEFAULT 0
		MIGRATE EXISTING ROWS AS placeServerPing USING $value ?? 0 FALLBACK 0;
	DEFINE FIELD OVERWRITE updated ON place TYPE datetime DEFAULT ALWAYS time::now()
		MIGRATE EXISTING ROWS AS placeUpdated USING <datetime> $value FALLBACK d'1970-01-01T00:00:00Z';

	# Older stores can retain values after their field definitions have been removed.
	UPDATE place UNSET dedicated, serverAddress, serverPort, serverTicket
	WHERE dedicated IS NOT NONE OR serverAddress IS NOT NONE OR serverPort IS NOT NONE OR serverTicket IS NOT NONE
	RETURN NONE;

	# Migration expressions cannot use randomness. Generate missing private tickets before the transaction commits.
	UPDATE place SET privateTicket = rand::id() WHERE privateTicket = "" RETURN NONE;
COMMIT TRANSACTION;
DEFINE INDEX IF NOT EXISTS placePublicationI ON place FIELDS publicationKey UNIQUE;

DEFINE EVENT OVERWRITE retireProfiles ON TABLE place
	WHEN $before.storeLaunch != NONE AND ($before.storeLaunch != $after.storeLaunch OR $after.deleted)
	THEN {
		LET $placeId = record::id($before.id);
		DELETE profileLease:[$placeId]..[$placeId + 1] RETURN NONE;
	};

DEFINE TABLE OVERWRITE playing SCHEMAFULL TYPE RELATION FROM user TO place ENFORCED;
	DEFINE FIELD OVERWRITE id ON playing TYPE string;
	# A play ticket can only be used shortly after it's created. Tickets from before this field existed get the epoch, so they are never accepted.
	DEFINE FIELD OVERWRITE created ON playing TYPE datetime DEFAULT time::now()
		MIGRATE EXISTING ROWS AS playingCreated USING <datetime> $value FALLBACK d'1970-01-01T00:00:00Z';
	DEFINE FIELD OVERWRITE ping ON playing TYPE datetime DEFAULT ALWAYS time::now();
	DEFINE FIELD OVERWRITE valid ON playing TYPE bool DEFAULT true;
	DEFINE FIELD OVERWRITE mobile ON playing TYPE option<bool>;
	# The Orbiter claims a single-use launch code before the signed configuration is issued.
	DEFINE FIELD OVERWRITE claimed ON playing TYPE option<datetime>;
	# Relay admission reserves a slot. Only the host's receipt starts a visit.
	DEFINE FIELD OVERWRITE admitted ON playing TYPE option<datetime>;
	DEFINE FIELD OVERWRITE joined ON playing TYPE option<datetime>;
	DEFINE FIELD OVERWRITE codeHash ON playing TYPE option<string>;
	DEFINE INDEX IF NOT EXISTS playingCode ON playing FIELDS codeHash;
	DEFINE FIELD OVERWRITE connection ON playing TYPE option<string>;
	DEFINE FIELD OVERWRITE engine ON playing TYPE option<int>;
	DEFINE FIELD OVERWRITE clientPort ON playing TYPE option<int>;
	DEFINE FIELD OVERWRITE configured ON playing TYPE option<datetime>;
	DEFINE FIELD OVERWRITE profileLaunch ON playing TYPE option<string>;
	# Bind private admissions to the link authorised when the play ticket was requested.
	DEFINE FIELD OVERWRITE accessHash ON playing TYPE option<string>;
	# A live slot includes connections that are still loading. Presence also requires a confirmed join.
	DEFINE FIELD OVERWRITE active ON playing TYPE bool COMPUTED
		claimed IS NOT NONE AND created > time::now() - 1d AND ping > time::now() - 35s;

DEFINE FUNCTION OVERWRITE fn::canJoinPlace($playing: record<playing>, $mobile: bool) {
	LET $place = $playing.out;
	IF $place.deleted { RETURN false };
	IF $mobile AND ($place.clientVersion != 2016 OR $place.mobileEnabled = false) { RETURN false };
	IF $playing.in.permissionLevel >= 3 { RETURN true };
	IF $place.joinsDisabled { RETURN false };
	IF !$place.privateServer { RETURN true };
	RETURN $playing.accessHash IS NOT NONE AND $playing.accessHash = crypto::sha256($place.privateTicket)
};

# Every play session that has finished, under the id it had in playing. They are kept forever, away from the current sessions, since finding the players of a place or the status of a user reads all of their rows in playing.
# Indexes on playing wouldn't do instead: SurrealDB doesn't use them in computed fields, functions or subqueries that refer to the parent
DEFINE TABLE OVERWRITE playHistory SCHEMAFULL TYPE NORMAL;
	DEFINE FIELD OVERWRITE id ON playHistory TYPE string;
	# Unknown for sessions that were replaced before this table existed
	DEFINE FIELD OVERWRITE claimed ON playHistory TYPE option<datetime>;
	DEFINE FIELD OVERWRITE created ON playHistory TYPE datetime;
	DEFINE FIELD OVERWRITE joined ON playHistory TYPE option<datetime>;
	DEFINE FIELD OVERWRITE ping ON playHistory TYPE datetime;
	DEFINE FIELD OVERWRITE place ON playHistory TYPE record<place>;
	# Whether the session was ended by the user claiming another ticket, rather than by its pings stopping
	DEFINE FIELD OVERWRITE replaced ON playHistory TYPE bool;
	DEFINE FIELD OVERWRITE user ON playHistory TYPE record<user>;
	DEFINE INDEX IF NOT EXISTS playHistoryUser ON playHistory FIELDS user;
	DEFINE INDEX IF NOT EXISTS playHistoryPlace ON playHistory FIELDS place, user;

# Deletion and the request to close the exact relay connection commit together.
DEFINE TABLE OVERWRITE playRevocation SCHEMAFULL TYPE NORMAL;
	DEFINE FIELD OVERWRITE placeId ON playRevocation TYPE int;
	DEFINE FIELD OVERWRITE connection ON playRevocation TYPE string;
	DEFINE FIELD OVERWRITE launchHash ON playRevocation TYPE string;
	DEFINE FIELD OVERWRITE created ON playRevocation TYPE datetime DEFAULT time::now();
DEFINE EVENT OVERWRITE revokePlay ON TABLE playing
	WHEN $event = "DELETE" AND $before.connection != NONE AND $before.profileLaunch != NONE
	THEN {
		UPSERT type::record("playRevocation", record::id($before.id)) SET
			placeId = record::id($before.out), connection = $before.connection, launchHash = $before.profileLaunch RETURN NONE;
	};

DEFINE FUNCTION OVERWRITE fn::endSessions($sessions: array<record<playing>>, $replaced: bool) {
	INSERT INTO playHistory (
		SELECT
			record::id(id) AS id,
			claimed,
			created,
			joined,
			ping,
			out AS place,
			$replaced OR claimed IS NONE AS replaced,
			in AS user
		FROM $sessions
	) RETURN NONE;
	DELETE $sessions RETURN NONE;
};

# Leaves only current sessions and usable tickets. A session is only finished after an hour without pings, as they also stop when the Site is down. Tickets that were never claimed aren't worth keeping
DEFINE FUNCTION OVERWRITE fn::tidySessions($sessions: array<record<playing>>) {
	fn::endSessions(
		SELECT VALUE id FROM $sessions
		WHERE !valid AND (claimed IS NONE OR ping < time::now() - 1h),
		false
	);
	DELETE (SELECT VALUE id FROM $sessions WHERE valid AND created < time::now() - 5m) RETURN NONE;
};

# Also moves the sessions from before playHistory existed. It's one statement, so if it's interrupted, nothing has moved and it starts again next time
fn::tidySessions(SELECT VALUE id FROM playing);

# Keep private Notes out of general user lookups. Each record uses its author's ID.
DEFINE TABLE OVERWRITE profileNote SCHEMAFULL TYPE NORMAL;
	DEFINE FIELD OVERWRITE id ON profileNote TYPE string;
	DEFINE FIELD OVERWRITE text ON profileNote TYPE string ASSERT string::len($value) <= 60 AND ($value != "" OR $this.song IS NOT NONE);
	DEFINE FIELD OVERWRITE song ON profileNote TYPE option<object>;
		DEFINE FIELD OVERWRITE song.id ON profileNote TYPE int;
		DEFINE FIELD OVERWRITE song.title ON profileNote TYPE string;
		DEFINE FIELD OVERWRITE song.artist ON profileNote TYPE string;
		DEFINE FIELD OVERWRITE song.artwork ON profileNote TYPE option<string>;
		DEFINE FIELD OVERWRITE song.explicit ON profileNote TYPE option<bool>;
		DEFINE FIELD OVERWRITE song.url ON profileNote TYPE string;
		DEFINE FIELD OVERWRITE song.preview ON profileNote TYPE string;
	DEFINE FIELD OVERWRITE expires ON profileNote TYPE datetime;
	DEFINE INDEX IF NOT EXISTS profileNoteExpiry ON profileNote FIELDS expires;
	DELETE profileNote WHERE expires <= time::now();

DEFINE TABLE OVERWRITE recentlyWorn SCHEMAFULL TYPE RELATION FROM user TO asset ENFORCED;
	DEFINE FIELD OVERWRITE id ON recentlyWorn TYPE string;
	DEFINE FIELD OVERWRITE time ON recentlyWorn TYPE datetime DEFAULT ALWAYS time::now();

# Only a SHA-256 hash of each recovery token is stored, so read access to the database doesn't give access to accounts. Tokens are deleted once used.
DEFINE TABLE OVERWRITE recoveryCode SCHEMAFULL TYPE NORMAL;
	# Clears out codes from before tokens were hashed, along with any that have expired. This must run before the hash field is defined, as SurrealDB won't add a required field to a table with rows that don't have it.
	DELETE recoveryCode WHERE hash IS NONE OR expires < time::now();
	DEFINE FIELD OVERWRITE id ON recoveryCode TYPE string;
	DEFINE FIELD OVERWRITE created ON recoveryCode TYPE datetime DEFAULT ALWAYS time::now();
	DEFINE FIELD OVERWRITE expires ON recoveryCode TYPE datetime DEFAULT ALWAYS time::now() + 1h;
	DEFINE FIELD OVERWRITE hash ON recoveryCode TYPE string;
	DEFINE FIELD OVERWRITE user ON recoveryCode TYPE record<user>;
	REMOVE FIELD IF EXISTS code ON recoveryCode;
	REMOVE FIELD IF EXISTS used ON recoveryCode;
DEFINE INDEX IF NOT EXISTS recoveryCodeHashI ON recoveryCode COLUMNS hash UNIQUE;

DEFINE TABLE OVERWRITE regKey SCHEMAFULL TYPE NORMAL;
	DEFINE FIELD OVERWRITE id ON regKey TYPE string;
	DEFINE FIELD OVERWRITE created ON regKey TYPE datetime DEFAULT ALWAYS time::now();
	DEFINE FIELD OVERWRITE creator ON regKey TYPE record<user>;
	DEFINE FIELD OVERWRITE expiry ON regKey TYPE option<datetime>; # null -> NULL, undefined -> NONE
	DEFINE FIELD OVERWRITE usesLeft ON regKey TYPE int;

DEFINE TABLE OVERWRITE render SCHEMAFULL TYPE NORMAL;
	DEFINE FIELD OVERWRITE id ON render TYPE string;
	DEFINE FIELD OVERWRITE created ON render TYPE datetime DEFAULT ALWAYS time::now();
	DEFINE FIELD OVERWRITE completed ON render TYPE option<datetime>; # hmm...
	DEFINE FIELD OVERWRITE downloadHash ON render TYPE option<string>;
	DEFINE FIELD OVERWRITE expires ON render TYPE option<datetime>;
	DEFINE FIELD OVERWRITE fileVersion ON render TYPE option<string>;
	DEFINE FIELD OVERWRITE relativeId ON render TYPE string | int;
	DEFINE FIELD OVERWRITE status ON render TYPE string DEFAULT "Pending";
	DEFINE FIELD OVERWRITE type ON render TYPE string;

DEFINE TABLE OVERWRITE thumbnailCache SCHEMAFULL TYPE NORMAL;
	DEFINE FIELD OVERWRITE id ON thumbnailCache TYPE int;
	DEFINE FIELD OVERWRITE height ON thumbnailCache TYPE int;
	DEFINE FIELD OVERWRITE url ON thumbnailCache TYPE string;
	DEFINE FIELD OVERWRITE width ON thumbnailCache TYPE int;

DEFINE TABLE OVERWRITE report SCHEMAFULL TYPE RELATION FROM user TO user ENFORCED;
	DEFINE FIELD OVERWRITE id ON report TYPE string;
	DEFINE FIELD OVERWRITE category ON report TYPE string;
	DEFINE FIELD OVERWRITE note ON report TYPE string;
	DEFINE FIELD OVERWRITE time ON report TYPE datetime DEFAULT ALWAYS time::now();
	DEFINE FIELD OVERWRITE url ON report TYPE string;

DEFINE TABLE OVERWRITE request SCHEMAFULL TYPE RELATION FROM user TO user ENFORCED;
	DEFINE FIELD OVERWRITE id ON request TYPE string;
	DEFINE FIELD OVERWRITE notification ON request TYPE option<record<notification>>;
	DEFINE FIELD OVERWRITE created ON request TYPE datetime DEFAULT ALWAYS time::now();

DEFINE TABLE OVERWRITE session SCHEMAFULL TYPE NORMAL;
	DEFINE FIELD OVERWRITE id ON session TYPE string;
	DEFINE FIELD OVERWRITE created ON session TYPE datetime DEFAULT ALWAYS time::now();
	DEFINE FIELD OVERWRITE expires ON session TYPE datetime DEFAULT ALWAYS time::now() + 30d;

# the awesomest table in Mercury Core
# What's in it? Nobody knooooowssssssss
DEFINE TABLE OVERWRITE stuff SCHEMALESS;

DEFINE TABLE OVERWRITE outfit SCHEMAFULL TYPE NORMAL;
	DEFINE FIELD OVERWRITE owner ON outfit TYPE record<user>;
	DEFINE FIELD OVERWRITE name ON outfit TYPE string ASSERT string::len($value) > 0 AND string::len($value) <= 32;
	DEFINE FIELD OVERWRITE items ON outfit TYPE array<int>;
	DEFINE FIELD OVERWRITE colours ON outfit TYPE object FLEXIBLE;
	DEFINE FIELD OVERWRITE thumbnail ON outfit TYPE string;
	DEFINE FIELD OVERWRITE updated ON outfit TYPE datetime DEFAULT time::now();
	DEFINE INDEX OVERWRITE outfitOwner ON outfit FIELDS owner;

DEFINE TABLE OVERWRITE user SCHEMAFULL TYPE NORMAL;
	DEFINE FIELD OVERWRITE appearanceChanged ON user TYPE option<datetime>;
	DEFINE FIELD IF NOT EXISTS starterPlaceChecked ON user TYPE option<bool>;
	DEFINE FIELD OVERWRITE pendingStarterPlace ON user TYPE option<record<place>>;
	DEFINE FIELD OVERWRITE avatarTask ON user TYPE option<record<render>>;
	DEFINE FIELD OVERWRITE avatarRender ON user TYPE option<string>;
	DEFINE FIELD OVERWRITE avatarModel ON user TYPE option<bool>;
	DEFINE FIELD OVERWRITE id ON user TYPE string;
	DEFINE FIELD OVERWRITE admin ON user TYPE bool DEFAULT count(SELECT 1 FROM user) == 0; # Only the first account should be admin
	DEFINE FIELD OVERWRITE bodyColours ON user TYPE object;
		DEFINE FIELD OVERWRITE bodyColours.Head ON user TYPE int;
		DEFINE FIELD OVERWRITE bodyColours.LeftArm ON user TYPE int;
		DEFINE FIELD OVERWRITE bodyColours.LeftLeg ON user TYPE int;
		DEFINE FIELD OVERWRITE bodyColours.RightArm ON user TYPE int;
		DEFINE FIELD OVERWRITE bodyColours.RightLeg ON user TYPE int;
		DEFINE FIELD OVERWRITE bodyColours.Torso ON user TYPE int;
	DEFINE FIELD OVERWRITE created ON user TYPE datetime DEFAULT ALWAYS time::now();
	DEFINE FIELD OVERWRITE css ON user TYPE string DEFAULT ALWAYS "";
	DEFINE FIELD OVERWRITE description ON user TYPE array<object> DEFAULT ALWAYS [];
		DEFINE FIELD OVERWRITE description.*.text ON user TYPE string;
		DEFINE FIELD OVERWRITE description.*.updated ON user TYPE datetime DEFAULT ALWAYS time::now();
	DEFINE FIELD OVERWRITE email ON user TYPE string
		ASSERT string::is_email($value) OR $value == "";
	DEFINE FIELD OVERWRITE hashedPassword ON user TYPE string;
	DEFINE FIELD OVERWRITE lastOnline ON user TYPE datetime DEFAULT ALWAYS time::now();
	DEFINE FIELD OVERWRITE locale ON user TYPE option<string>;
	DEFINE FIELD OVERWRITE permissionLevel ON user TYPE int;
	DEFINE FIELD OVERWRITE playRevision ON user TYPE option<int>;
	DEFINE FIELD OVERWRITE bannerPlace ON user TYPE option<record<place>>;
	DEFINE FIELD OVERWRITE profileBanner ON user TYPE option<string>;
	DEFINE FIELD OVERWRITE pendingBanner ON user TYPE option<string>;
	DEFINE FIELD OVERWRITE bannerSubmitted ON user TYPE option<datetime>;
	DEFINE FIELD OVERWRITE profileLayout ON user TYPE option<string>;
	DEFINE FIELD OVERWRITE status ON user TYPE string COMPUTED
		IF ->playing[WHERE active AND joined IS NOT NONE] {
			"Playing"
		} ELSE IF lastOnline > time::now() - 35s {
			"Online"
		} ELSE {
			"Offline"
		}; # parens no longer needed
	DEFINE FIELD OVERWRITE theme ON user TYPE int DEFAULT 0;
	DEFINE FIELD OVERWRITE username ON user TYPE string;
# SurrealDB won't redefine a field while an index reads it, so the index is rebuilt each time
REMOVE INDEX IF EXISTS usernameLowerI ON user;
	# Lowercased copy of username, kept up to date on every write. Usernames are matched case-insensitively at login and password reset, so they need to be unique case-insensitively too. This can't be a COMPUTED field (those can't be indexed), and existing rows start empty and are filled in below, since the migration expression can't read other fields.
	DEFINE FIELD OVERWRITE usernameLower ON user TYPE string VALUE string::lowercase(username)
		MIGRATE EXISTING ROWS AS userUsernameLower USING $value ?? "" FALLBACK "";
DEFINE INDEX IF NOT EXISTS usernameI ON user COLUMNS username UNIQUE;
IF !record::exists(stuff:starterPlacesV1) {
	DEFINE INDEX IF NOT EXISTS starterPlaceCheckedI ON user FIELDS starterPlaceChecked;
};
# Index substrings up to the username limit for live suggestions, including single characters and underscores.
DEFINE ANALYZER IF NOT EXISTS usernameParts TOKENIZERS blank FILTERS lowercase, ngram(1,21);
DEFINE INDEX IF NOT EXISTS usernamePartsI ON user FIELDS username FULLTEXT ANALYZER usernameParts BM25;
# Accounts whose usernames differ only in case must be renamed or removed by hand before the site can start
LET $usernameCollisions = SELECT string::lowercase(username) AS name, count() AS n FROM user GROUP BY name;
IF array::len($usernameCollisions.filter(|$c| $c.n > 1)) > 0 {
	THROW "Several users have usernames that differ only in case: " + <string> $usernameCollisions.filter(|$c| $c.n > 1).map(|$c| $c.name) + ". Rename or remove all but one of each before starting the site.";
};
UPDATE user SET usernameLower = string::lowercase(username) WHERE usernameLower = "";
DEFINE INDEX IF NOT EXISTS usernameLowerI ON user COLUMNS usernameLower UNIQUE;
# SurrealDB won't redefine a field while an index reads it, so the index is rebuilt each time
REMOVE INDEX IF EXISTS emailLowerI ON user;
	# Lowercased, trimmed copy of email, or NONE when the address is empty. Unique indexes ignore NONE, so accounts without an email never collide while real addresses stay unique.
	DEFINE FIELD OVERWRITE emailLower ON user TYPE option<string> VALUE IF string::trim(email ?? "") == "" { NONE } ELSE { string::lowercase(string::trim(email)) }
		MIGRATE EXISTING ROWS AS userEmailLower USING $value ?? "" FALLBACK "";
# Accounts whose emails differ only in case or surrounding whitespace must be changed or removed by hand before the site can start
LET $emailCollisions = SELECT string::lowercase(string::trim(email ?? "")) AS address, count() AS n FROM user WHERE string::trim(email ?? "") != "" GROUP BY address;
IF array::len($emailCollisions.filter(|$c| $c.n > 1)) > 0 {
	THROW "Several users have emails that differ only in case or surrounding whitespace: " + <string> $emailCollisions.filter(|$c| $c.n > 1).map(|$c| $c.address) + ". Change or remove all but one of each before starting the site.";
};
UPDATE user SET emailLower = IF string::trim(email ?? "") == "" { NONE } ELSE { string::lowercase(string::trim(email)) } WHERE emailLower = "";
DEFINE INDEX IF NOT EXISTS emailLowerI ON user COLUMNS emailLower UNIQUE;

DEFINE TABLE OVERWRITE used SCHEMAFULL TYPE RELATION FROM user TO regKey ENFORCED;
	DEFINE FIELD OVERWRITE id ON used TYPE string;

DEFINE TABLE OVERWRITE wearing SCHEMAFULL TYPE RELATION FROM user TO asset ENFORCED;
	DEFINE FIELD OVERWRITE id ON wearing TYPE string;
	DEFINE FIELD OVERWRITE time ON wearing TYPE datetime DEFAULT ALWAYS time::now();

DEFINE FUNCTION OVERWRITE fn::assetId() {
	RETURN rand::int(100_000_000, 999_999_999);
};

DEFINE FUNCTION OVERWRITE fn::auditLog($action: string, $note: string, $user: record<user>) {
	CREATE auditLog CONTENT {
		action: $action,
		note: $note,
		user: $user,
	};
};

DEFINE FUNCTION OVERWRITE fn::clampPages($count: number, $pages: number) {
	RETURN math::max([math::ceil(<float> $count / 50), 1]);
};

# Staff may see warnings, but only the Accounts panel lists banned and terminated accounts.
DEFINE FUNCTION OVERWRITE fn::userVisible($account: record<user>, $includeWarnings: bool) {
	RETURN !($account<-moderation[WHERE active AND (!$includeWarnings OR type IN ["Ban", "Termination"])]);
};

DEFINE FUNCTION OVERWRITE fn::authorVisible($post: record<comment>) {
	RETURN !($post<-createdComment<-user[WHERE !fn::userVisible(id, true)]);
};

DEFINE FUNCTION OVERWRITE fn::currentContent($thing: array) {
	RETURN (SELECT text, updated FROM $thing
	ORDER BY updated)[$].text
};

DEFINE FUNCTION OVERWRITE fn::getComments($comment: record<comment>, $depth: number, $user: record<user>) {
    IF $depth > 9 {
        RETURN [];
    };

	RETURN SELECT
		record::id(id) AS id,
		author,
		# Only the newest version: earlier ones include the text of deleted and moderated comments
		(SELECT text, updated FROM $parent.content
		ORDER BY updated DESC LIMIT 1) AS content,
		array::flatten(
			(SELECT 
				fn::getComments($this.id, $depth + 1, $user) AS comments,
				pinned,
				score
			FROM $comment<-commentLink<-comment
			ORDER BY pinned DESC, score DESC).comments
		) AS comments,
		created,
		dislikes,
		likes,
		SELECT VALUE record::id(id)
		FROM $comment->commentLink->comment AS parentId,
		pinned,
		score,
		type,
		visibility,
		(IF type[0] == "forum" {
			{
				type: "forum", // for easier switching n things
				category: (SELECT VALUE name
					FROM ONLY type::record("forumCategory", $this.type[1])),
				post: IF type[2] {
					(SELECT fn::currentContent($this.content) AS currentContent
						FROM ONLY type::record("comment", $this.type[2])).currentContent
				},
			}
		} ELSE IF type[0] == "asset" {
			{
				type: "asset",
				asset: (SELECT VALUE name
					FROM ONLY type::record("asset", $this.type[1])),
				slug: "", // replaced l8r
			}
		}) AS info
	FROM $comment WHERE fn::authorVisible(id);
};

DEFINE FUNCTION OVERWRITE fn::notify($sender: record, $receiver: record, $type: string, $detail: option<string>, $relativeId: string) {
	RETURN RELATE $sender->notification->$receiver CONTENT {
		detail: $detail,
		read: false,
		relativeId: $relativeId,
		type: $type,
	};
};

# Events are mad awesome but they result in bugs that are FUCKING IMPOSSIBLE TO TRACK DOWN
# IF SOMETHING INSANE IS HAPPENING TO THE DATABASE THE CAUSE IS PROBABLY HERE
DEFINE EVENT OVERWRITE bannerCreateLog ON TABLE banner
WHEN $event = "CREATE" THEN
	fn::auditLog("Administration", string::concat('Create banner "', $after.body, '"'), $after.creator);
# Banner changes are logged by the admin actions instead, so the log names the admin who made them
REMOVE EVENT IF EXISTS bannerDeleteLog ON TABLE banner;
DEFINE EVENT OVERWRITE regKeyCreateLog ON TABLE regKey
WHEN $event = "CREATE" THEN
	fn::auditLog("Administration", string::concat("Create registration key ", record::id($after.id)), $after.creator);

# separation of concerns, maaaan

DEFINE FUNCTION OVERWRITE fn::filterGames($thing: object) {
	RETURN !$thing.privateServer AND !$thing.deleted
};

# Whether a place has no slot for a user. Moderators can always join, and a user's own sessions don't count against them. Places from before limits were stored have a limit of 0, which means there is none.
DEFINE FUNCTION OVERWRITE fn::placeFull($place: record<place>, $user: record<user>) {
	RETURN $user.permissionLevel < 4 AND $place.maxPlayers > 0 AND $place.maxPlayers <= array::len(
		SELECT VALUE id FROM $place<-playing
		WHERE in != $user AND active
	)
};

# remember to get ya parameters in the right order here
# A bare fuzzy score also matches scattered letters ("the" scores 50 against "Something Else Entirely"), so substrings match directly and anything else needs a score above the measured noise
DEFINE FUNCTION OVERWRITE fn::search($query: string, $match: string) {
	LET $needle = string::trim($match);
	RETURN string::len($needle) > 0 AND (string::contains(string::lowercase($query), string::lowercase($needle)) OR string::similarity::fuzzy($query, $needle) > 60);
};

# client settings (FFlags), one row per flag. Seeded once from src/routes/api/settings.json, then edited here
DEFINE TABLE OVERWRITE fflag SCHEMAFULL TYPE NORMAL;
DEFINE FIELD OVERWRITE name ON fflag TYPE string;
DEFINE FIELD OVERWRITE value ON fflag TYPE string | number | bool;
DEFINE INDEX OVERWRITE fflagName ON fflag FIELDS name UNIQUE;
DEFINE TABLE OVERWRITE fflagSeed SCHEMAFULL TYPE NORMAL;
DEFINE FIELD OVERWRITE seededAt ON fflagSeed TYPE datetime;
