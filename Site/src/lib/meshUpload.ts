import { formatNumber } from "#lib/i18n.ts"
import { m } from "#lib/paraglide/messages.js"

export const meshUploadMaxBytes = 20_000_000
export const meshUploadV1TriangleLimit = 10_922
export const meshUploadV2VertexLimit = 32_768
export const meshUploadV2TriangleLimit = 200_000
export const meshUploadAccept = ".mesh"

const maxMegabytes = (): string => formatNumber(meshUploadMaxBytes / 1_000_000)

export const meshUploadHelp = (): string =>
	m.mesh_upload_help({
		maxMB: maxMegabytes(),
		v1Triangles: formatNumber(meshUploadV1TriangleLimit),
		v2Triangles: formatNumber(meshUploadV2TriangleLimit),
		v2Vertices: formatNumber(meshUploadV2VertexLimit),
	})
export const meshUploadTooLarge = (): string =>
	m.mesh_upload_too_large({ maxMB: maxMegabytes() })
