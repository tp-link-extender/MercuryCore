IF $action = "rename" {
	UPDATE $outfit SET name = $name WHERE owner = $user RETURN VALUE id;
} ELSE {
	DELETE $outfit WHERE owner = $user RETURN BEFORE;
};
