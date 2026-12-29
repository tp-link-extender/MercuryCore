// Local Studio sessions have no authenticated Mercury join ticket.
export const r15TestUsername = (placeId: number): string =>
	placeId > 0 ? "taskmanager" : ""
