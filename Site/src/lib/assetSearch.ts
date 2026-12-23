export const assetSearchLimit = 100

export const assetSearch = (params: URLSearchParams): string =>
	params.get("q")?.trim().slice(0, assetSearchLimit) ?? ""
