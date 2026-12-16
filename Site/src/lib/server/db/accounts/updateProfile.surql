BEGIN TRANSACTION;
LET $og = SELECT VALUE fn::currentContent($this.description) FROM ONLY $user;
LET $new = $description ?? "";

UPDATE $user SET theme = $theme;

IF $og != $new {
	UPDATE $user SET description += {
		text: $new,
	};
};
COMMIT TRANSACTION;
