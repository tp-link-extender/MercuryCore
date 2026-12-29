// Routes that return images or audio. Browsers request these repeatedly for previews and playback, so they skip recording a user as seen and sending their stipend.
const mediaPaths: readonly RegExp[] = Object.freeze([
	/^\/admin\/asset\/thumbnail$/,
	/^\/studio\/places\/\d+\/thumbnail$/,
	/^\/asset\/avatar$/,
	/^\/thumbs\/avatar\.ashx$/,
	/^\/api\/avatar\/[^/]+$/,
	/^\/api\/audio\/\d{9}$/,
	/^\/place\/[^/]+\/[^/]+\/(icon|thumbnail\/[^/]+)$/,
	/^\/catalog\/[^/]+\/[^/]+\/icon$/,
	/^\/assets\/(icon|favicon)$/,
	/^\/favicon\.ico$/,
])

/**
 * Finds whether a request path is for a media route.
 * @param pathname The path of the request, without the query string.
 */
export const isMediaRoute = (pathname: string): boolean =>
	mediaPaths.some(path => path.test(pathname))
