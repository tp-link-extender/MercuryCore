BEGIN TRANSACTION;
LET $og = SELECT VALUE fn::currentContent($this.description) FROM ONLY $user;
LET $new = $description ?? "";

IF $theme IS NOT NONE { UPDATE $user SET theme = $theme; };

IF $og != $new {
	UPDATE $user SET description += {
		text: $new,
	};
};
COMMIT TRANSACTION;
