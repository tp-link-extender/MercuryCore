// Stripe-style WebGL gradient, vendored from stripe-gradient 1.0.1 (MIT, see LICENSE.md) and trimmed to the single use on the home page.
import fragmentSource from "./fragment.glsl?raw"
import noiseSource from "./noise.glsl?raw"
import vertexSource from "./vertex.glsl?raw"

/** The canvas is always drawn at this height, and CSS stretches it to fill the viewport. */
const drawHeight = 600
const xDensity = 0.06
const yDensity = 0.16
/** Caps the time step per frame, so the gradient does not jump after the tab is backgrounded. */
const maxFrameDelta = 1000 / 15
const startTime = 1253106

const colourVariables = [
	"--gradient-color-1",
	"--gradient-color-2",
	"--gradient-color-3",
	"--gradient-color-4",
] as const

type Colour = [number, number, number]

interface Plane {
	readonly indices: Uint16Array
	readonly position: Float32Array
	readonly uvNorm: Float32Array
}

const parseHexColour = (hex: string): Colour | undefined => {
	const match = /^#([\da-f]{2})([\da-f]{2})([\da-f]{2})$/i.exec(hex.trim())
	if (!match) return undefined
	const [, r, g, b] = match
	return [
		Number.parseInt(r, 16) / 255,
		Number.parseInt(g, 16) / 255,
		Number.parseInt(b, 16) / 255,
	]
}

const readColours = (element: Element): Colour[] | undefined => {
	const style = getComputedStyle(element)
	const colours: Colour[] = []
	for (const name of colourVariables) {
		const colour = parseHexColour(style.getPropertyValue(name))
		if (!colour) return undefined
		colours.push(colour)
	}
	return colours
}

const compileShader = (
	gl: WebGLRenderingContext,
	type: GLenum,
	source: string
): WebGLShader | undefined => {
	const shader = gl.createShader(type)
	if (!shader) return undefined
	gl.shaderSource(shader, source)
	gl.compileShader(shader)
	if (gl.getShaderParameter(shader, gl.COMPILE_STATUS)) return shader
	console.error(gl.getShaderInfoLog(shader))
	return undefined
}

const createProgram = (gl: WebGLRenderingContext): WebGLProgram | undefined => {
	const vertex = compileShader(
		gl,
		gl.VERTEX_SHADER,
		`precision highp float;\n${noiseSource}\n${vertexSource}`
	)
	const fragment = compileShader(gl, gl.FRAGMENT_SHADER, fragmentSource)
	const program = gl.createProgram()
	if (!vertex || !fragment || !program) return undefined
	gl.attachShader(program, vertex)
	gl.attachShader(program, fragment)
	gl.linkProgram(program)
	if (gl.getProgramParameter(program, gl.LINK_STATUS)) return program
	console.error(gl.getProgramInfoLog(program))
	return undefined
}

/** Builds a flat grid of quads, lying in the XZ plane, spanning the given width and the drawing height. */
const createPlane = (width: number): Plane => {
	const xSegments = Math.ceil(width * xDensity)
	const ySegments = Math.ceil(drawHeight * yDensity)
	const segmentWidth = width / xSegments
	const segmentHeight = drawHeight / ySegments
	const position = new Float32Array(2 * (xSegments + 1) * (ySegments + 1))
	const uvNorm = new Float32Array(position.length)
	const indices = new Uint16Array(6 * xSegments * ySegments)

	for (let y = 0; y <= ySegments; y++) {
		const t = -drawHeight / 2 + y * segmentHeight
		for (let x = 0; x <= xSegments; x++) {
			const vertex = y * (xSegments + 1) + x
			position[2 * vertex] = -width / 2 + x * segmentWidth
			position[2 * vertex + 1] = -t
			uvNorm[2 * vertex] = (x / xSegments) * 2 - 1
			uvNorm[2 * vertex + 1] = 1 - (y / ySegments) * 2
		}
	}

	for (let y = 0; y < ySegments; y++)
		for (let x = 0; x < xSegments; x++) {
			const i = y * (xSegments + 1) + x
			indices.set(
				[
					i,
					i + 1 + xSegments,
					i + 1,
					i + 1,
					i + 1 + xSegments,
					i + 2 + xSegments,
				],
				(y * xSegments + x) * 6
			)
		}

	return { indices, position, uvNorm }
}

/** Orthographic projection matrix in column-major order, mapping the drawing area to clip space. */
const projection = (width: number): number[] => [
	2 / width,
	0,
	0,
	0,
	0,
	2 / drawHeight,
	0,
	0,
	0,
	0,
	-0.0005,
	0,
	0,
	0,
	0,
	1,
]

/**
 * Starts animating a gradient on the given canvas, with colours read from the `--gradient-color-1` to `--gradient-color-4` CSS variables.
 * Returns a function that stops the animation and removes the listeners.
 */
export const initGradient = (canvas: HTMLCanvasElement): (() => void) => {
	const colours = readColours(canvas)
	const gl = canvas.getContext("webgl", { antialias: true })
	const program = gl && createProgram(gl)
	if (!colours || !gl || !program) return () => {}

	gl.useProgram(program)

	const positionLocation = gl.getAttribLocation(program, "position")
	const uvNormLocation = gl.getAttribLocation(program, "uvNorm")
	const projectionLocation = gl.getUniformLocation(
		program,
		"projectionMatrix"
	)
	const resolutionLocation = gl.getUniformLocation(program, "resolution")
	const timeLocation = gl.getUniformLocation(program, "u_time")
	const coloursLocation = gl.getUniformLocation(program, "u_colors")

	const positionBuffer = gl.createBuffer()
	const uvNormBuffer = gl.createBuffer()
	const indexBuffer = gl.createBuffer()

	gl.uniform3fv(coloursLocation, colours.flat())
	gl.enableVertexAttribArray(positionLocation)
	gl.enableVertexAttribArray(uvNormLocation)

	let time = startTime
	let last = 0
	let indexCount = 0
	let frame = 0

	const resize = (): void => {
		const width = window.innerWidth
		canvas.width = width
		canvas.height = drawHeight
		gl.viewport(0, 0, width, drawHeight)
		gl.uniform2f(resolutionLocation, width, drawHeight)
		gl.uniformMatrix4fv(projectionLocation, false, projection(width))

		const plane = createPlane(width)
		indexCount = plane.indices.length

		gl.bindBuffer(gl.ARRAY_BUFFER, positionBuffer)
		gl.bufferData(gl.ARRAY_BUFFER, plane.position, gl.STATIC_DRAW)
		gl.vertexAttribPointer(positionLocation, 2, gl.FLOAT, false, 0, 0)

		gl.bindBuffer(gl.ARRAY_BUFFER, uvNormBuffer)
		gl.bufferData(gl.ARRAY_BUFFER, plane.uvNorm, gl.STATIC_DRAW)
		gl.vertexAttribPointer(uvNormLocation, 2, gl.FLOAT, false, 0, 0)

		gl.bindBuffer(gl.ELEMENT_ARRAY_BUFFER, indexBuffer)
		gl.bufferData(gl.ELEMENT_ARRAY_BUFFER, plane.indices, gl.STATIC_DRAW)
	}

	const render = (now: number): void => {
		frame = requestAnimationFrame(render)

		// Only every other frame is drawn, as in the original library. The skipped frames still advance time on the next draw.
		if (document.hidden || Math.floor(now) % 2 === 0) return

		time += Math.min(now - last, maxFrameDelta)
		last = now
		gl.uniform1f(timeLocation, time)
		gl.drawElements(gl.TRIANGLES, indexCount, gl.UNSIGNED_SHORT, 0)
	}

	resize()
	window.addEventListener("resize", resize)
	frame = requestAnimationFrame(render)

	return () => {
		cancelAnimationFrame(frame)
		window.removeEventListener("resize", resize)
	}
}
