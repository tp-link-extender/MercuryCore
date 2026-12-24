import { createSign } from "node:crypto"

// Read once and reused, so signing doesn't hit the disk on every loadscript request
let key: Promise<string> | undefined
const privateKey = () =>
	(key ??= Bun.file("../data/PrivateKey.pem")
		.text()
		.catch((err: unknown) => {
			key = undefined
			throw err
		}))

/**
 * Signs a Lua script with a private key by adding a signature to the top of the script.
 * @param data The Lua script to sign.
 * @param assetId The asset ID of the script, if required.
 * @returns A signed version of the script.
 * @example
 * const signedScript = await SignScript(`print "Hello, world!"`)
 */
export async function SignScript(data: string, assetId?: number) {
	const signed = `${assetId ? `--rbxassetid%${assetId}%` : ""}\n${data}`
	const sig = createSign("sha1")
		.update(signed)
		.sign(await privateKey(), "base64")
	return `--rbxsig%${sig}%${signed}`
}

/**
 * Signs other data with a private key by adding a signature to the top of the script.
 * @param data The data to sign.
 * @returns A signed version of the data.
 * @example
 * const signedData = await SignData(`{"name": "Heliodex"}`)
 */
export async function SignData(data: string) {
	const signed = `\r\n${data}` // the \r is apparently required here
	const sig = createSign("sha1")
		.update(signed)
		.sign(await privateKey(), "base64")
	return `--rbxsig%${sig}%${signed}`
}

/** Signs a Lua script that is made for each request, and responds with it so that it is never cached. */
export const signedScriptResponse = async (script: string): Promise<Response> =>
	new Response(await SignScript(script), {
		headers: {
			"Cache-Control": "no-store",
			"Content-Type": "text/plain; charset=utf-8",
			"X-Content-Type-Options": "nosniff",
		},
	})
