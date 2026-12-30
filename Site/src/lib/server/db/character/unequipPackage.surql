BEGIN TRANSACTION;
UPDATE $user SET avatarTask = NONE, appearanceChanged = time::now() RETURN NONE;
# unequipping a package: every item inside it stops being worn

DELETE $user->wearing WHERE out IN $children;
COMMIT TRANSACTION;
