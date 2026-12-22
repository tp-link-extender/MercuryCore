// Routes that only return an image file. Browsers request these for every icon and avatar on a page, so they skip the work that only matters for a person browsing, such as recording them as seen and sending their stipend
const imagePaths: readonly RegExp[] = Object.freeze([
	/^\/admin\/asset\/thumbnail$/,
	/^\/studio\/places\/\d+\/thumbnail$/,
	/^\/api\/avatar\/[^/]+$/,
	/^\/place\/[^/]+\/[^/]+\/(icon|thumbnail\/[^/]+)$/,
	/^\/catalog\/[^/]+\/[^/]+\/icon$/,
	/^\/assets\/(icon|favicon)$/,
	/^\/favicon\.ico$/,
])

/**
 * Finds whether a request path is for an image route, rather than a page or an action.
 * @param pathname The path of the request, without the query string.
 */
export const isImageRoute = (pathname: string): boolean =>
	imagePaths.some(path => path.test(pathname))
