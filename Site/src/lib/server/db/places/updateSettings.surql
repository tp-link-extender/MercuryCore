BEGIN TRANSACTION;
LET $og = SELECT VALUE fn::currentContent($this.description) FROM ONLY $place;
LET $new = $description ?? "";

UPDATE $place SET name = $name;

IF $og != $new {
	UPDATE $place SET description += {
		text: $new,
	};
};
COMMIT TRANSACTION;
