BEGIN TRANSACTION;
UPDATE $user SET avatarTask = NONE, appearanceChanged = time::now() RETURN NONE;
DELETE $user->wearing WHERE out = $asset;
COMMIT TRANSACTION;
