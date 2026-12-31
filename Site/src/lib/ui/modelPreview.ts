import {
	Box2,
	Box3,
	type BufferGeometry,
	type Group,
	LoadingManager,
	Mesh,
	type MeshStandardMaterial,
	PerspectiveCamera,
	ShaderMaterial,
	type Texture,
	Vector2,
	Vector3,
	WebGLRenderer,
	WebGLRenderTarget,
} from "three"
import { GLTFLoader } from "three/examples/jsm/loaders/GLTFLoader.js"

interface Model {
	baseZoom: number
	dispose(): void
	extent: number
	item: boolean
	scene: Group
	target: Vector3
}

export interface ModelViewer {
	dispose(): void
	load(url: string, signal: AbortSignal, item?: boolean): Promise<void>
	setActive(active: boolean): void
}

const initialYaw = Math.PI + 0.46
const initialPitch = 0.418
const fullTurn = Math.PI * 2
const turnDuration = 24_000

// The 2016 thumbnail renderer shades display RGB with neutral ambient light, a 14:00 sun, and a weaker fill from the opposite direction.
function previewMaterial(source: MeshStandardMaterial): ShaderMaterial {
	return new ShaderMaterial({
		defines: source.map ? { TEXTURED: 1 } : {},
		depthWrite: source.depthWrite,
		fragmentShader: `
			uniform vec3 base;
			uniform float opacity;
			uniform float cutoff;
			uniform sampler2D image;
			varying vec2 texCoord;
			varying vec2 lighting;
			void main() {
				vec4 color = vec4(base, opacity);
				#ifdef TEXTURED
					color *= texture2D(image, texCoord);
				#endif
				if (color.a < cutoff) discard;
				color = linearToOutputTexel(color);
				gl_FragColor = vec4(color.rgb * lighting.x + lighting.y, color.a);
			}
		`,
		side: source.side,
		transparent: source.transparent,
		uniforms: {
			base: { value: source.color },
			cutoff: { value: source.alphaTest },
			image: { value: source.map },
			opacity: { value: source.opacity },
		},
		vertexShader: `
			varying vec2 texCoord;
			varying vec2 lighting;
			void main() {
				vec4 pos = modelViewMatrix * vec4(position, 1.0);
				vec3 sun = mat3(viewMatrix) * vec3(-0.475, 0.823, 0.313);
				vec3 n = normalize(normalMatrix * normal);
				float facing = dot(n, sun);
				float diffuse = 0.5 + 0.675 * max(facing, -0.4 * facing);
				vec3 halfway = normalize(sun - normalize(pos.xyz));
				// The exported mesh has no gloss channel. Use the 2016 plastic highlight.
				float shine = facing > 0.0 ? 0.27 * pow(max(dot(n, halfway), 0.0), 9.0) : 0.0;
				lighting = vec2(diffuse, shine);
				texCoord = uv;
				gl_Position = projectionMatrix * pos;
			}
		`,
	})
}

// The preview only accepts a self-contained GLB published by the Site.
async function readModel(
	url: string,
	signal: AbortSignal,
	item: boolean
): Promise<Model> {
	const response = await fetch(url, { signal })
	if (!response.ok) throw new Error("Model unavailable")
	const bytes = await response.arrayBuffer()
	signal.throwIfAborted()
	const loader = new GLTFLoader(new LoadingManager())
	loader.manager.setURLModifier(path => {
		if (!path.startsWith("blob:"))
			throw new Error("External model resource")
		return path
	})
	const { scene } = await loader.parseAsync(bytes, "")
	const geometries = new Set<BufferGeometry>()
	const materials = new Map<MeshStandardMaterial, ShaderMaterial>()
	const textures = new Set<Texture>()
	function shade(source: MeshStandardMaterial): ShaderMaterial {
		const cached = materials.get(source)
		if (cached) return cached
		const material = previewMaterial(source)
		materials.set(source, material)
		if (source.map) textures.add(source.map)
		source.dispose()
		return material
	}
	scene.traverse(object => {
		if (!(object instanceof Mesh)) return
		geometries.add(object.geometry)
		object.material = Array.isArray(object.material)
			? object.material.map(shade)
			: shade(object.material)
	})
	function dispose(): void {
		for (const geometry of geometries) geometry.dispose()
		for (const material of materials.values()) material.dispose()
		for (const texture of textures) {
			texture.dispose()
			if (
				typeof ImageBitmap !== "undefined" &&
				texture.image instanceof ImageBitmap
			)
				texture.image.close()
		}
	}
	const bounds = new Box3().setFromObject(scene)
	const size = bounds.getSize(new Vector3())
	const extent = Math.max(size.x, size.y, size.z)
	if (!extent || !Number.isFinite(extent) || signal.aborted) {
		dispose()
		signal.throwIfAborted()
		throw new Error("Invalid model dimensions")
	}
	return {
		baseZoom: 1.05,
		dispose,
		extent,
		item,
		scene,
		target: bounds.getCenter(new Vector3()),
	}
}

// Measure the visible silhouette once on load. Unused vertices and transparent parts can skew the exported bounds.
function fitItem(
	model: Model,
	camera: PerspectiveCamera,
	renderer: WebGLRenderer
): void {
	const size = 160
	const probe = new WebGLRenderTarget(size, size)
	const pixels = new Uint8Array(size * size * 4)
	camera.zoom = 1.5
	camera.setViewOffset(size, size, 0, 0, size, size)
	try {
		renderer.setRenderTarget(probe)
		renderer.render(model.scene, camera)
		renderer.readRenderTargetPixels(probe, 0, 0, size, size, pixels)
	} finally {
		renderer.setRenderTarget(null)
		probe.dispose()
	}
	const bounds = new Box2()
	const point = new Vector2()
	for (let i = 0; i < size * size; i++) {
		if (!pixels[i * 4 + 3]) continue
		bounds.expandByPoint(point.set(i % size, Math.floor(i / size)))
	}
	if (bounds.isEmpty()) return
	// Leave room around the longest side for rotation and the preview controls.
	const span = bounds.getSize(point)
	model.baseZoom =
		(camera.zoom * size * 0.64) / (Math.max(span.x, span.y) + 1)
	// Map the centre of the occupied pixels back to the orbit plane.
	const centre = bounds
		.getCenter(point)
		.addScalar(0.5)
		.multiplyScalar(2 / size)
		.subScalar(1)
	const depth = model.target.project(camera).z
	model.target.set(centre.x, centre.y, depth).unproject(camera)
}

export function createModelViewer(canvas: HTMLCanvasElement): ModelViewer {
	const lifetime = new AbortController()
	const { signal } = lifetime
	let model: Model | undefined
	let source: string | undefined
	let frame = 0
	const resize = new ResizeObserver(fit)
	const camera = new PerspectiveCamera(70)
	const renderer = new WebGLRenderer({
		alpha: true,
		antialias: true,
		canvas,
		powerPreference: "low-power",
	})
	renderer.setPixelRatio(Math.min(window.devicePixelRatio, 2))
	const clamp = (v: number, min: number, max: number): number =>
		Math.min(max, Math.max(min, v))
	let yaw = initialYaw
	let pitch = initialPitch
	let zoom = 1
	const points = new Map<number, PointerEvent>()
	const reducedMotion = window.matchMedia("(prefers-reduced-motion: reduce)")
	let active = false
	let idleTimer: number | undefined
	let animate: ((now: number) => boolean) | undefined

	function beginOrbit(): void {
		const start = performance.now()
		// Return along the shortest arc, even after dragging through several turns.
		const angle = yaw - initialYaw
		const yawOffset = Math.atan2(Math.sin(angle), Math.cos(angle))
		const pitchOffset = pitch - initialPitch
		const zoomOffset = zoom - 1
		const duration = yawOffset || pitchOffset || zoomOffset ? 600 : 0
		let lastTick = -1
		animate = (now): boolean => {
			const elapsed = Math.max(0, now - start)
			if (elapsed < duration) {
				const t = elapsed / duration
				const remaining = 1 - t * t * (3 - 2 * t)
				yaw = initialYaw + yawOffset * remaining
				pitch = initialPitch + pitchOffset * remaining
				zoom = 1 + zoomOffset * remaining
				return true
			}
			// Limit idle GPU work to 30 frames per second, independent of refresh rate.
			const spinning = elapsed - duration
			const tick = Math.floor((spinning * 30) / 1000)
			if (tick === lastTick) return false
			lastTick = tick
			yaw =
				initialYaw +
				((spinning % turnDuration) / turnDuration) * fullTurn
			pitch = initialPitch
			zoom = 1
			return true
		}
		schedule()
	}
	function restartIdle(): void {
		window.clearTimeout(idleTimer)
		animate = undefined
		if (!active || points.size || document.hidden || reducedMotion.matches)
			return
		idleTimer = window.setTimeout(beginOrbit, 3000)
	}
	document.addEventListener("visibilitychange", restartIdle, { signal })
	reducedMotion.addEventListener("change", restartIdle, { signal })
	function positionCamera({ target, extent, item }: Model): void {
		const distance = extent * (item ? 2.1 : 0.99)
		camera.position
			.setFromSphericalCoords(distance, Math.PI / 2 - pitch, yaw)
			.add(target)
		camera.lookAt(target)
	}
	function draw(now: number): void {
		frame = 0
		const { clientWidth: w, clientHeight: h } = canvas
		if (!w || !h || !model || signal.aborted) return
		if (animate) {
			schedule()
			if (!animate(now)) return
		}
		const { scene, item } = model
		camera.zoom = zoom * model.baseZoom * Math.min(1, w / h)
		camera.setViewOffset(w, h, 0, item ? 0 : -h * 0.046, w, h)
		positionCamera(model)
		renderer.render(scene, camera)
	}
	function schedule(): void {
		if (!frame && !signal.aborted) frame = requestAnimationFrame(draw)
	}
	function reset(): void {
		yaw = initialYaw
		pitch = initialPitch
		zoom = 1
		restartIdle()
		schedule()
	}
	canvas.addEventListener(
		"pointerdown",
		event => {
			if (event.button !== 0) return
			canvas.setPointerCapture(event.pointerId)
			points.set(event.pointerId, event)
			restartIdle()
		},
		{ signal }
	)
	canvas.addEventListener(
		"pointermove",
		event => {
			const prev = points.get(event.pointerId)
			if (!prev) return
			points.set(event.pointerId, event)
			const other = [...points.values()].find(
				p => p.pointerId !== event.pointerId
			)
			if (other) {
				const distance = (p: PointerEvent): number =>
					Math.max(
						1,
						Math.hypot(
							p.clientX - other.clientX,
							p.clientY - other.clientY
						)
					)
				zoom = clamp(
					(zoom * distance(event)) / distance(prev),
					0.75,
					1.85
				)
			} else {
				const width = canvas.getBoundingClientRect().width
				yaw -= ((event.clientX - prev.clientX) * 5.4) / width
				if (event.pointerType !== "touch")
					pitch = clamp(
						pitch + ((event.clientY - prev.clientY) * 2.6) / width,
						-0.67,
						0.92
					)
			}
			schedule()
		},
		{ signal }
	)
	function release(event: PointerEvent): void {
		if (points.delete(event.pointerId)) restartIdle()
	}
	canvas.addEventListener("pointerup", release, { signal })
	canvas.addEventListener("pointercancel", release, { signal })
	canvas.addEventListener("lostpointercapture", release, { signal })
	canvas.addEventListener(
		"wheel",
		event => {
			if (event.ctrlKey || event.metaKey) return
			restartIdle()
			const next = clamp(
				zoom * Math.exp(-event.deltaY * 0.0018),
				0.75,
				1.85
			)
			if (next === zoom) return
			event.preventDefault()
			zoom = next
			schedule()
		},
		{ passive: false, signal }
	)
	canvas.addEventListener("dblclick", reset, { signal })
	canvas.addEventListener(
		"keydown",
		event => {
			switch (event.key) {
				case "Home":
					event.preventDefault()
					reset()
					return
				case "ArrowLeft":
					yaw += Math.PI / 8
					break
				case "ArrowRight":
					yaw -= Math.PI / 8
					break
				case "ArrowUp":
					zoom = clamp(zoom + 0.125, 0.75, 1.85)
					break
				case "ArrowDown":
					zoom = clamp(zoom - 0.125, 0.75, 1.85)
					break
				default:
					return
			}
			event.preventDefault()
			restartIdle()
			schedule()
		},
		{ signal }
	)
	function fit(): void {
		renderer.setSize(canvas.clientWidth, canvas.clientHeight, false)
		schedule()
	}
	resize.observe(canvas)
	fit()
	return {
		dispose(): void {
			lifetime.abort()
			window.clearTimeout(idleTimer)
			resize.disconnect()
			cancelAnimationFrame(frame)
			model?.dispose()
			renderer.dispose()
			renderer.forceContextLoss()
		},
		async load(url, request, item = false): Promise<void> {
			if (url === source && model?.item === item) {
				reset()
				return
			}
			const next = await readModel(url, request, item)
			if (request.aborted || signal.aborted) {
				next.dispose()
				return
			}
			model?.dispose()
			model = next
			source = url
			camera.near = model.extent * 0.01
			camera.far = model.extent * 12
			reset()
			if (item) {
				positionCamera(model)
				fitItem(model, camera, renderer)
			}
		},
		setActive(value): void {
			active = value
			restartIdle()
		},
	}
}
