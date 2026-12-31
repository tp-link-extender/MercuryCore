/** A place's name without the "[2013] " style prefix, for where its version is already shown. */
export function placeTitle(
	name: string,
	clientVersion: number | string
): string {
	const prefix = `[${clientVersion}] `
	return (name.startsWith(prefix) && name.slice(prefix.length)) || name
}
