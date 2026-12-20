LET $place = CREATE ONLY place CONTENT {
	id: $id,
	description: [{
		text: $description,
	}],
	maxPlayers: $maxPlayers,
	name: $name,
	privateServer: true,
	clientVersion: $clientVersion,
};
