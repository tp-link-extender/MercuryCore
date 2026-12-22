import { m } from "#lib/paraglide/messages.js"
import {
	scriptUploadMaxBytes,
	scriptUploadTooLarge,
} from "#lib/scriptUpload.ts"

/** Decode source text without interpreting or running it. */
export function decodeScriptSource(buffer: ArrayBuffer): string | undefined {
	if (!buffer.byteLength || buffer.byteLength > scriptUploadMaxBytes) return
	let source: string
	try {
		source = new TextDecoder("utf-8", {
			fatal: true,
			ignoreBOM: true,
		}).decode(buffer)
	} catch {
		return
	}
	if (!source.trim()) return
	for (const char of source) {
		const code = char.codePointAt(0) ?? 0
		if (
			(code < 32 && code !== 9 && code !== 10 && code !== 13) ||
			(code >= 127 && code <= 159) ||
			code === 0x061c ||
			code === 0x200e ||
			code === 0x200f ||
			(code >= 0x202a && code <= 0x202e) ||
			(code >= 0x2066 && code <= 0x2069)
		)
			return
	}
	return source
}

export function scriptUploadProblem(
	file: File,
	buffer: ArrayBuffer
): string | undefined {
	if (buffer.byteLength > scriptUploadMaxBytes) return scriptUploadTooLarge()
	if (
		!file.name.toLowerCase().endsWith(".lua") ||
		decodeScriptSource(buffer) === undefined
	)
		return m.script_upload_invalid()
}
