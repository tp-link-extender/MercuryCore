// Query parameters that act as credentials, so they mustn't end up in logs
const secretParams =
	/([?&])(ticket|joinTicket|serverTicket|privateTicket|privateServer|downloadTicket)=[^&#]*/gi

export const redactSearch = (search: string): string =>
	search.replaceAll(secretParams, "$1$2=[redacted]")
