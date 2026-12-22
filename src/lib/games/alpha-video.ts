/**
 * Video with transparency, drawn onto a canvas.
 *
 * Flash video could carry an alpha channel; no single web format does in every
 * browser. So these files are twice as tall as the picture: the color on top,
 * the matte (white = solid) underneath, and a small WebGL shader puts the two
 * back together. A clip without a matte is drawn straight from the video.
 */

const VERTEX = `attribute vec2 p;
varying vec2 uv;
void main() {
	uv = vec2(p.x * 0.5 + 0.5, 0.5 - p.y * 0.5);
	gl_Position = vec4(p, 0.0, 1.0);
}`;
// Sampling stops half a texel short of the seam, so neither half bleeds into
// the other. The color is premultiplied, which is what the canvas expects.
const FRAGMENT = `precision mediump float;
varying vec2 uv;
uniform sampler2D frame;
uniform float texel;
void main() {
	float y = clamp(uv.y * 0.5, texel, 0.5 - texel);
	float a = texture2D(frame, vec2(uv.x, y + 0.5)).g;
	a = clamp((a - 0.04) / 0.92, 0.0, 1.0);
	gl_FragColor = vec4(texture2D(frame, vec2(uv.x, y)).rgb * a, a);
}`;

/** One WebGL canvas composites every clip: browsers limit how many can exist. */
class Compositor {
	readonly canvas = document.createElement('canvas');
	#gl: WebGLRenderingContext | null;
	#texel: WebGLUniformLocation | null = null;
	#users = 0;
	#slow: CanvasRenderingContext2D | null = null;

	constructor() {
		this.#gl = this.canvas.getContext('webgl', {
			premultipliedAlpha: true,
			preserveDrawingBuffer: true,
		});
		// Lost with the graphics driver: ask for it back, then set it up again.
		this.canvas.addEventListener('webglcontextlost', (e) => e.preventDefault());
		this.canvas.addEventListener('webglcontextrestored', () => this.#setUp());
		this.#setUp();
	}

	#setUp() {
		const gl = this.#gl;
		if (!gl) return;
		const program = gl.createProgram();
		for (const [type, source] of [
			[gl.VERTEX_SHADER, VERTEX],
			[gl.FRAGMENT_SHADER, FRAGMENT],
		] as const) {
			const shader = gl.createShader(type);
			if (!shader) return;
			gl.shaderSource(shader, source);
			gl.compileShader(shader);
			gl.attachShader(program, shader);
		}
		gl.linkProgram(program);
		gl.useProgram(program);
		gl.bindBuffer(gl.ARRAY_BUFFER, gl.createBuffer());
		gl.bufferData(
			gl.ARRAY_BUFFER,
			new Float32Array([-1, -1, 1, -1, -1, 1, 1, 1]),
			gl.STATIC_DRAW,
		);
		const p = gl.getAttribLocation(program, 'p');
		gl.enableVertexAttribArray(p);
		gl.vertexAttribPointer(p, 2, gl.FLOAT, false, 0, 0);
		gl.bindTexture(gl.TEXTURE_2D, gl.createTexture());
		for (const [name, value] of [
			[gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE],
			[gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE],
			[gl.TEXTURE_MIN_FILTER, gl.LINEAR],
			[gl.TEXTURE_MAG_FILTER, gl.LINEAR],
		] as const)
			gl.texParameteri(gl.TEXTURE_2D, name, value);
		this.#texel = gl.getUniformLocation(program, 'texel');
	}

	/** Puts a video's current frame, with its matte applied, on the canvas. */
	render(video: HTMLVideoElement) {
		const gl = this.#gl;
		if (!gl || gl.isContextLost()) return this.#renderSlow(video);
		const w = video.videoWidth;
		const h = video.videoHeight / 2;
		if (this.canvas.width !== w || this.canvas.height !== h) {
			this.canvas.width = w;
			this.canvas.height = h;
		}
		gl.viewport(0, 0, w, h);
		gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGB, gl.RGB, gl.UNSIGNED_BYTE, video);
		gl.uniform1f(this.#texel, 0.5 / video.videoHeight);
		gl.clearColor(0, 0, 0, 0);
		gl.clear(gl.COLOR_BUFFER_BIT);
		gl.drawArrays(gl.TRIANGLE_STRIP, 0, 4);
		return this.canvas;
	}

	/** The same picture without WebGL, which some browsers have switched off. */
	#renderSlow(video: HTMLVideoElement) {
		this.#slow ??= document
			.createElement('canvas')
			.getContext('2d', { willReadFrequently: true });
		const c = this.#slow;
		if (!c) return null;
		const w = video.videoWidth;
		const h = video.videoHeight / 2;
		if (c.canvas.width !== w || c.canvas.height !== h * 2) {
			c.canvas.width = w;
			c.canvas.height = h * 2;
		}
		c.drawImage(video, 0, 0);
		const color = c.getImageData(0, 0, w, h);
		const matte = c.getImageData(0, h, w, h).data;
		for (let i = 0; i < matte.length; i += 4)
			color.data[i + 3] = ((matte[i + 1] / 255 - 0.04) / 0.92) * 255;
		c.putImageData(color, 0, 0);
		return c.canvas;
	}

	join() {
		this.#users++;
	}
	leave() {
		if (--this.#users > 0) return;
		this.#gl?.getExtension('WEBGL_lose_context')?.loseContext();
		compositor = null;
	}
}
let compositor: Compositor | null = null;

export type VideoOptions = {
	/** The file is color over matte. */
	alpha?: boolean;
	loop?: boolean;
	/** Has a soundtrack to be heard. */
	sound?: boolean;
	fps?: number;
	/** 'auto' fetches the file at once, 'none' waits for play(). */
	preload?: 'auto' | 'metadata' | 'none';
	/** Needed for files on another host, or the canvas can't read them. */
	cross_origin?: boolean;
};

export class AlphaVideo {
	readonly element: HTMLVideoElement;
	readonly alpha: boolean;
	readonly fps: number;
	/** The last frame drawn. */
	#frame: HTMLCanvasElement | null = null;
	#drawn_at = -1;
	#wanted = false;

	constructor(src: string, options: VideoOptions = {}) {
		const el = document.createElement('video');
		if (options.cross_origin) el.crossOrigin = 'anonymous';
		el.muted = !options.sound;
		el.loop = !!options.loop;
		el.playsInline = true;
		el.disablePictureInPicture = true;
		el.disableRemotePlayback = true;
		el.preload = options.preload ?? 'auto';
		el.src = src;
		this.element = el;
		this.alpha = !!options.alpha;
		this.fps = options.fps ?? 30;
		if (this.alpha) (compositor ??= new Compositor()).join();
	}

	/** Resolves once the first frame can be drawn (or after a wait: some phones hold off until a tap). */
	ready(): Promise<void> {
		const el = this.element;
		return new Promise((resolve, reject) => {
			if (el.readyState >= 2) return resolve();
			el.addEventListener('loadeddata', () => resolve(), { once: true });
			el.addEventListener('error', () => reject(el.error), { once: true });
			setTimeout(resolve, 5000);
		});
	}

	/** The frame showing, counted from 1 like Flash's. */
	get frame() {
		return Math.floor(this.element.currentTime * this.fps + 0.01) + 1;
	}
	get playing() {
		return this.#wanted;
	}
	get ended() {
		return this.element.ended;
	}

	play(from?: number) {
		if (from !== undefined) this.element.currentTime = from;
		this.#wanted = true;
		// Refused before the first tap on some phones: the next play() works.
		this.element.play().catch(() => {});
	}
	pause() {
		this.#wanted = false;
		this.element.pause();
	}
	/** Holds and resumes without forgetting which clips were meant to be playing. */
	hold(held: boolean) {
		if (!this.#wanted) return;
		if (held) this.element.pause();
		else if (!this.element.ended) this.element.play().catch(() => {});
	}

	draw(ctx: CanvasRenderingContext2D, x: number, y: number, w: number, h: number) {
		const el = this.element;
		// The last frame is kept: a video has none to give while it seeks, which a
		// looping one does every time around.
		if (el.readyState >= 2 && !el.seeking && el.currentTime !== this.#drawn_at) {
			const source = this.alpha ? compositor?.render(el) : el;
			if (source) {
				const width = el.videoWidth;
				const height = el.videoHeight / (this.alpha ? 2 : 1);
				this.#drawn_at = el.currentTime;
				if (!this.#frame) {
					this.#frame = document.createElement('canvas');
					// Given back blank after the browser lost it: draw the frame again.
					this.#frame.addEventListener('contextrestored', () => (this.#drawn_at = -1));
				}
				if (this.#frame.width !== width || this.#frame.height !== height) {
					this.#frame.width = width;
					this.#frame.height = height;
				}
				const c = this.#frame.getContext('2d');
				if (this.alpha) c?.clearRect(0, 0, width, height);
				// Only the top half of the matted fallback is the picture.
				c?.drawImage(source, 0, 0, width, height, 0, 0, width, height);
			}
		}
		if (this.#frame) ctx.drawImage(this.#frame, x, y, w, h);
	}

	destroy() {
		this.element.pause();
		this.element.removeAttribute('src');
		this.element.load();
		this.#frame = null;
		if (this.alpha) compositor?.leave();
	}
}
