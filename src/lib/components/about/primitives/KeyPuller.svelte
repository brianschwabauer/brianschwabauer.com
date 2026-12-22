<script lang="ts">
	/**
	 * A chroma key on real footage: pick a color out of the picture and every
	 * pixel close to it becomes the newsroom. Nothing says it has to be the green.
	 *
	 * With the tripod off, the camera that shot the footage sways, so the anchor
	 * drifts against a set that doesn't. The desk is its own layer in front, which
	 * is what gives the float away: the footage has a bottom edge.
	 */
	import { Range, Toggle } from '@delightstack/components/form';
	import { ripple } from '@delightstack/utilities';

	const WIDTH = 960;
	const HEIGHT = 540;
	const SET_URL = '/story/newsroom.jpg';
	const DESK_URL = '/story/newsroom-desk.webp';
	const TOLERANCE = 34;

	type Rgb = [number, number, number];
	/** One pick of the eyedropper. Tolerance 0 and no color is untouched footage. */
	interface Key {
		color: Rgb;
		on: boolean;
	}

	let host = $state<HTMLElement>();
	let canvas = $state<HTMLCanvasElement>();
	let video = $state<HTMLVideoElement>();
	let near = $state(false);
	let on_screen = $state(false);
	/** False without WebGL: there is nothing to key with. */
	let { supported = $bindable(true) }: { supported?: boolean } = $props();

	let picked = $state<Rgb>();
	let hovered = $state<Rgb>();
	let tolerance = $state(TOLERANCE);
	let tripod = $state(false);

	/* The render loop reads these every frame, so they stay plain. */
	let current: Key = { color: [0, 0, 0], on: false };
	let previous: Key = { color: [0, 0, 0], on: false };
	/** Where the last pick landed (0–1), and how far its wipe has spread. */
	let wipe = { x: 0.5, y: 0.5, spread: 1 };
	/** The loupe's center in 0–1 canvas space, while something points at the picture. */
	let loupe = $state.raw<{ x: number; y: number }>();
	let drift = { x: 0, y: 0, angle: 0, scale: 1, amount: 0 };

	const FRAGMENT = `
		precision highp float;
		varying vec2 v_uv;
		uniform sampler2D u_video, u_set, u_desk;
		uniform vec3 u_key_a, u_key_b;
		uniform float u_on_a, u_on_b, u_tolerance, u_spread;
		uniform vec2 u_wipe;
		uniform vec4 u_drift;
		uniform vec3 u_loupe;
		uniform vec3 u_loupe_color;
		const float ASPECT = ${(WIDTH / HEIGHT).toFixed(5)};

		vec3 split(vec3 c) {
			float y = dot(c, vec3(0.299, 0.587, 0.114));
			return vec3(y, (c.b - y) * 0.564, (c.r - y) * 0.713);
		}
		// Screen position to footage position, through the camera's sway.
		vec2 sway(vec2 uv) {
			vec2 p = (uv - 0.5) * vec2(ASPECT, 1.0);
			float s = sin(u_drift.z), c = cos(u_drift.z);
			p = mat2(c, -s, s, c) * p / u_drift.w;
			return p / vec2(ASPECT, 1.0) + 0.5 - u_drift.xy;
		}
		float keep(vec3 c, vec3 key) {
			vec3 a = split(c), b = split(key);
			// A saturated key ignores brightness, so folds and shadows in the blanket
			// go with it. A gray one has nothing else to tell a shirt from hair by.
			float gray = 1.0 - smoothstep(0.02, 0.12, length(b.yz));
			float strength = length(b.yz);
			vec2 hue = strength > 0.0 ? b.yz / strength : vec2(1.0, 0.0);
			float along = dot(a.yz, hue) - strength;
			// Greener than the green that was picked is still the blanket.
			if (gray < 1.0) along = min(along, mix(0.0, along, gray));
			float across = dot(a.yz, vec2(-hue.y, hue.x));
			vec3 d = vec3((a.x - b.x) * mix(0.05, 0.55, gray), along, across);
			return smoothstep(u_tolerance, u_tolerance * 1.3 + 0.015, length(d));
		}
		vec3 composite(vec2 uv, vec3 key, float on) {
			vec2 at = sway(uv);
			vec2 edge = smoothstep(vec2(0.0), vec2(0.002), at) * smoothstep(vec2(0.0), vec2(0.002), 1.0 - at);
			vec3 shot = texture2D(u_video, at).rgb;
			if (on < 0.5) return texture2D(u_video, uv).rgb;
			float alpha = keep(shot, key) * edge.x * edge.y;
			// The green the blanket threw onto him comes off with it.
			float green = step(max(key.r, key.b) * 1.15, key.g);
			shot.g = mix(shot.g, min(shot.g, (shot.r + shot.b) * 0.5 + 0.02), green);
			vec3 color = mix(texture2D(u_set, uv).rgb, shot, alpha);
			vec4 desk = texture2D(u_desk, uv);
			return mix(color, desk.rgb, desk.a);
		}
		void main() {
			vec2 from = (v_uv - u_wipe) * vec2(ASPECT, 1.0);
			float inside = 1.0 - smoothstep(u_spread - 0.12, u_spread, length(from));
			vec3 color = composite(v_uv, u_key_b, u_on_b);
			if (inside < 1.0) color = mix(composite(v_uv, u_key_a, u_on_a), color, inside);

			if (u_loupe.z > 0.0) {
				vec2 d = (v_uv - u_loupe.xy) * vec2(ASPECT, 1.0);
				float r = length(d);
				if (r < u_loupe.z * 1.16) {
					// Big square pixels of the raw footage: what the eyedropper sees.
					float cell = u_loupe.z / 5.5;
					vec2 step_ = floor(d / cell + 0.5);
					vec2 at = sway(u_loupe.xy) + step_ * 0.0042 / vec2(ASPECT, 1.0);
					vec3 pixel = texture2D(u_video, clamp(at, 0.0, 1.0)).rgb;
					vec2 inner = abs(d / cell - step_);
					float line = step(0.46, max(inner.x, inner.y));
					pixel = mix(pixel, vec3(0.0), line * 0.18);
					if (step_ == vec2(0.0)) pixel = mix(pixel, vec3(1.0), line);
					float ring = smoothstep(u_loupe.z - 0.004, u_loupe.z, r);
					pixel = mix(pixel, u_loupe_color, ring);
					float rim = smoothstep(u_loupe.z * 1.12 - 0.003, u_loupe.z * 1.12, r);
					pixel = mix(pixel, vec3(1.0), rim);
					color = mix(pixel, color, smoothstep(u_loupe.z * 1.16 - 0.004, u_loupe.z * 1.16, r));
				}
			}
			gl_FragColor = vec4(color, 1.0);
		}`;
	const VERTEX = `
		attribute vec2 a_at;
		varying vec2 v_uv;
		void main() {
			v_uv = vec2(a_at.x * 0.5 + 0.5, 0.5 - a_at.y * 0.5);
			gl_Position = vec4(a_at, 0.0, 1.0);
		}`;

	$effect(() => {
		if (!host) return;
		const loader = new IntersectionObserver(([entry]) => (near = entry.isIntersecting), {
			rootMargin: '120% 0px',
		});
		const watcher = new IntersectionObserver(
			([entry]) => (on_screen = entry.isIntersecting),
		);
		loader.observe(host);
		watcher.observe(host);
		return () => {
			loader.disconnect();
			watcher.disconnect();
		};
	});

	$effect(() => {
		if (!video || !near) return;
		if (on_screen) video.play().catch(() => {});
		else video.pause();
	});

	$effect(() => {
		if (!canvas || !video || !near) return;
		const footage = video;
		const gl = canvas.getContext('webgl', { alpha: false, antialias: false });
		if (!gl) {
			supported = false;
			return;
		}

		const program = gl.createProgram();
		for (const [type, source] of [
			[gl.VERTEX_SHADER, VERTEX],
			[gl.FRAGMENT_SHADER, FRAGMENT],
		] as const) {
			const shader = gl.createShader(type);
			if (!shader) continue;
			gl.shaderSource(shader, source);
			gl.compileShader(shader);
			gl.attachShader(program, shader);
		}
		gl.linkProgram(program);
		if (!gl.getProgramParameter(program, gl.LINK_STATUS)) {
			console.error(gl.getProgramInfoLog(program));
			supported = false;
			return;
		}
		gl.useProgram(program);
		gl.bindBuffer(gl.ARRAY_BUFFER, gl.createBuffer());
		gl.bufferData(
			gl.ARRAY_BUFFER,
			new Float32Array([-1, -1, 3, -1, -1, 3]),
			gl.STATIC_DRAW,
		);
		const attribute = gl.getAttribLocation(program, 'a_at');
		gl.enableVertexAttribArray(attribute);
		gl.vertexAttribPointer(attribute, 2, gl.FLOAT, false, 0, 0);
		const at = (name: string) => gl.getUniformLocation(program, name);
		const uniforms = {
			key_a: at('u_key_a'),
			key_b: at('u_key_b'),
			on_a: at('u_on_a'),
			on_b: at('u_on_b'),
			tolerance: at('u_tolerance'),
			spread: at('u_spread'),
			wipe: at('u_wipe'),
			drift: at('u_drift'),
			loupe: at('u_loupe'),
			loupe_color: at('u_loupe_color'),
		};

		const layer = (unit: number, name: string) => {
			const texture = gl.createTexture();
			gl.activeTexture(gl.TEXTURE0 + unit);
			gl.bindTexture(gl.TEXTURE_2D, texture);
			gl.texImage2D(
				gl.TEXTURE_2D,
				0,
				gl.RGBA,
				1,
				1,
				0,
				gl.RGBA,
				gl.UNSIGNED_BYTE,
				new Uint8Array([0, 0, 0, 0]),
			);
			for (const side of [gl.TEXTURE_WRAP_S, gl.TEXTURE_WRAP_T])
				gl.texParameteri(gl.TEXTURE_2D, side, gl.CLAMP_TO_EDGE);
			for (const filter of [gl.TEXTURE_MIN_FILTER, gl.TEXTURE_MAG_FILTER])
				gl.texParameteri(gl.TEXTURE_2D, filter, gl.LINEAR);
			gl.uniform1i(at(name), unit);
		};
		layer(0, 'u_video');
		layer(1, 'u_set');
		layer(2, 'u_desk');
		let gone = false;
		const loadPicture = (unit: number, src: string) => {
			const image = new Image();
			image.src = src;
			image
				.decode()
				.then(() => {
					if (gone) return;
					gl.activeTexture(gl.TEXTURE0 + unit);
					gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, gl.RGBA, gl.UNSIGNED_BYTE, image);
				})
				.catch(() => {});
		};
		loadPicture(1, SET_URL);
		loadPicture(2, DESK_URL);

		const still = matchMedia('(prefers-reduced-motion: reduce)').matches;
		let frame = 0;
		let last = performance.now();
		let shown = false;
		const draw = (now: number) => {
			frame = requestAnimationFrame(draw);
			const dt = Math.min(0.05, (now - last) / 1000);
			last = now;
			if (!on_screen || footage.readyState < 2) return;

			gl.activeTexture(gl.TEXTURE0);
			gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGB, gl.RGB, gl.UNSIGNED_BYTE, footage);

			wipe.spread = still ? 3 : Math.min(3, wipe.spread + dt * (0.6 + wipe.spread * 3.2));
			// The tripod catches him quickly; without it he wanders off.
			const loose = current.on && !tripod ? 1 : 0;
			drift.amount += (loose - drift.amount) * (1 - Math.exp(-(loose ? 1.1 : 7) * dt));
			const t = still ? 2.4 : now / 1000;
			drift.x = drift.amount * (Math.sin(t * 0.61) * 0.07 + Math.sin(t * 1.7) * 0.012);
			// Mostly up: he floated.
			drift.y =
				drift.amount *
				(-0.2 + Math.sin(t * 0.83 + 1.2) * 0.085 + Math.sin(t * 2.1) * 0.01);
			drift.angle = drift.amount * Math.sin(t * 0.47 + 0.6) * 0.09;
			drift.scale = 1 - drift.amount * 0.25;

			gl.uniform3fv(uniforms.key_a, previous.color);
			gl.uniform3fv(uniforms.key_b, current.color);
			gl.uniform1f(uniforms.on_a, previous.on ? 1 : 0);
			gl.uniform1f(uniforms.on_b, current.on ? 1 : 0);
			gl.uniform1f(uniforms.tolerance, (tolerance / 100) ** 1.5 * 0.5);
			gl.uniform1f(uniforms.spread, wipe.spread);
			gl.uniform2f(uniforms.wipe, wipe.x, wipe.y);
			gl.uniform4f(uniforms.drift, drift.x, drift.y, drift.angle, drift.scale);
			gl.uniform3f(uniforms.loupe, loupe?.x ?? 0, loupe?.y ?? 0, loupe ? 0.13 : 0);
			if (loupe) {
				const color = sample(loupe.x, loupe.y);
				if (color) {
					hovered = color;
					gl.uniform3fv(uniforms.loupe_color, color);
				}
			}
			gl.drawArrays(gl.TRIANGLES, 0, 3);
			if (!shown) {
				shown = true;
				host?.toggleAttribute('data-live', true);
			}
		};
		frame = requestAnimationFrame(draw);
		return () => {
			gone = true;
			cancelAnimationFrame(frame);
			host?.toggleAttribute('data-live', false);
			gl.getExtension('WEBGL_lose_context')?.loseContext();
		};
	});

	/** The raw footage's color under a point of the picture, swayed as it is now. */
	let reader: OffscreenCanvasRenderingContext2D | null | undefined;
	function sample(x: number, y: number): Rgb | undefined {
		if (!video || video.readyState < 2) return;
		reader ??= new OffscreenCanvas(1, 1).getContext('2d', { willReadFrequently: true });
		if (!reader) return;
		// The same transform as the shader's `sway`.
		const aspect = WIDTH / HEIGHT;
		const sin = Math.sin(drift.angle);
		const cos = Math.cos(drift.angle);
		const px = (x - 0.5) * aspect;
		const py = y - 0.5;
		const u = (cos * px + sin * py) / drift.scale / aspect + 0.5 - drift.x;
		const v = (-sin * px + cos * py) / drift.scale + 0.5 - drift.y;
		const clamp = (n: number, max: number) => Math.min(max, Math.max(0, n));
		const SPOT = 7;
		reader.drawImage(
			video,
			clamp(u * WIDTH - SPOT / 2, WIDTH - SPOT),
			clamp(v * HEIGHT - SPOT / 2, HEIGHT - SPOT),
			SPOT,
			SPOT,
			0,
			0,
			1,
			1,
		);
		const [r, g, b] = reader.getImageData(0, 0, 1, 1).data;
		return [r / 255, g / 255, b / 255];
	}

	function pick(x: number, y: number) {
		const color = sample(x, y);
		if (!color) return;
		previous = current;
		current = { color, on: true };
		wipe = { x, y, spread: 0 };
		picked = color;
	}
	function reset() {
		previous = current;
		current = { color: [0, 0, 0], on: false };
		wipe = { x: 0.5, y: 0.5, spread: 0 };
		picked = undefined;
		tolerance = TOLERANCE;
		tripod = false;
	}

	function pointAt(e: PointerEvent & { currentTarget: HTMLElement }) {
		const rect = e.currentTarget.getBoundingClientRect();
		// A finger covers what it points at, so its loupe sits above it.
		const lift = e.pointerType === 'touch' ? 64 : 0;
		return {
			x: Math.min(1, Math.max(0, (e.clientX - rect.left) / rect.width)),
			y: Math.min(1, Math.max(0, (e.clientY - lift - rect.top) / rect.height)),
		};
	}
	/** A finger that stays put long enough gets the loupe; a quick tap just picks. */
	let pressing = false;
	function onpointerdown(e: PointerEvent & { currentTarget: HTMLElement }) {
		if (e.button !== 0) return;
		pressing = true;
	}
	function onpointermove(e: PointerEvent & { currentTarget: HTMLElement }) {
		if (e.pointerType === 'touch' && !pressing) return;
		loupe = pointAt(e);
	}
	function onpointerup(e: PointerEvent & { currentTarget: HTMLElement }) {
		if (!pressing) return;
		pressing = false;
		const rect = e.currentTarget.getBoundingClientRect();
		// Dragged with the loupe up: take what the loupe shows. Tapped: take the spot.
		const at =
			e.pointerType === 'touch' && loupe
				? loupe
				: {
						x: (e.clientX - rect.left) / rect.width,
						y: (e.clientY - rect.top) / rect.height,
					};
		if (at.x < 0 || at.x > 1 || at.y < 0 || at.y > 1) return;
		pick(at.x, at.y);
		if (e.pointerType === 'touch') loupe = undefined;
	}
	function leave() {
		pressing = false;
		loupe = undefined;
	}
	function onkeydown(e: KeyboardEvent) {
		const move = {
			ArrowLeft: [-1, 0],
			ArrowRight: [1, 0],
			ArrowUp: [0, -1],
			ArrowDown: [0, 1],
		}[e.key];
		if (move) {
			e.preventDefault();
			const from = loupe ?? { x: 0.2, y: 0.4 };
			loupe = {
				x: Math.min(1, Math.max(0, from.x + move[0] * 0.02)),
				y: Math.min(1, Math.max(0, from.y + move[1] * 0.035)),
			};
		} else if ((e.key === 'Enter' || e.key === ' ') && loupe) {
			e.preventDefault();
			pick(loupe.x, loupe.y);
		}
	}

	const hex = (color: Rgb) =>
		'#' +
		color
			.map((c) =>
				Math.round(c * 255)
					.toString(16)
					.padStart(2, '0'),
			)
			.join('');
	const chip = $derived(picked ? hex(picked) : undefined);
</script>

<div class="key-puller" bind:this={host}>
	<div class="monitor">
		<!-- svelte-ignore a11y_media_has_caption -->
		<video
			bind:this={video}
			src={near ? '/story/anchor.mp4' : undefined}
			width={WIDTH}
			height={HEIGHT}
			muted
			loop
			playsinline
			preload="none"
			aria-hidden="true"
			tabindex="-1">
		</video>
		{#if supported}
			{#key near}
				<!-- svelte-ignore a11y_no_noninteractive_tabindex, a11y_no_noninteractive_element_interactions, a11y_no_interactive_element_to_noninteractive_role -->
				<canvas
					bind:this={canvas}
					width={WIDTH}
					height={HEIGHT}
					tabindex="0"
					role="application"
					aria-label="Raw green screen footage of the anchor. Arrow keys move the eyedropper, Enter picks a color to remove."
					{onpointerdown}
					{onpointermove}
					{onpointerup}
					onpointerleave={leave}
					onpointercancel={leave}
					onblur={leave}
					{onkeydown}>
				</canvas>
			{/key}
			<span class="hint" class:gone={picked || loupe} aria-hidden="true">
				<svg viewBox="0 0 24 24">
					<path
						d="M11 7l6 6M13 9l-8.5 8.5V20H7l8.5-8.5M13.5 6.5l2.3-2.3a2.1 2.1 0 0 1 3 0l1 1a2.1 2.1 0 0 1 0 3l-2.3 2.3" />
				</svg>
				Pick a color
			</span>
		{/if}
	</div>
	{#if supported}
		<div class="controls" class:idle={!picked} inert={!picked} data-md="skip">
			<div class="swatch" style:--picked={chip ?? 'transparent'}>
				<span class="chip" aria-hidden="true"></span>
				<output aria-label="Key color">{chip ?? '#------'}</output>
			</div>
			<div class="tolerance">
				<span id="key-tolerance">Tolerance</span>
				<Range bind:value={tolerance} min={4} max={100} aria_label="Tolerance" />
			</div>
			<Toggle bind:checked={tripod} label="Tripod" />
			<button type="button" class="reset" onclick={reset} {@attach ripple()}>
				Start over
			</button>
		</div>
	{/if}
</div>

<style>
	.key-puller {
		--accent: #22ff90;
		color-scheme: dark;
		--color-action: var(--accent);
		--color-action-active: oklch(from var(--accent) calc(l * 1.06) c h);
		--color-text: #d8ffe6;
	}
	.monitor {
		position: relative;
		aspect-ratio: 16 / 9;
		overflow: hidden;
		border-radius: 12px;
		background: #0a1f12;

		@supports (corner-shape: squircle) {
			corner-shape: squircle;
			border-radius: 24px;
		}
	}
	video,
	canvas {
		position: absolute;
		inset: 0;
		display: block;
		width: 100%;
		height: 100%;
		object-fit: cover;
	}
	canvas {
		opacity: 0;
		cursor: crosshair;
		touch-action: pan-y;
		user-select: none;
		-webkit-user-select: none;
		-webkit-touch-callout: none;
		-webkit-tap-highlight-color: transparent;

		&:focus-visible {
			outline: 2px solid var(--accent);
			outline-offset: -4px;
		}
	}
	/* The loupe has its own crosshair. */
	@media (hover: hover) {
		canvas:hover {
			cursor: none;
		}
	}
	.key-puller:global([data-live]) canvas {
		opacity: 1;
	}

	/* Shown until the first color is picked, and only then. */
	.hint {
		position: absolute;
		left: 50%;
		bottom: 1rem;
		display: inline-flex;
		align-items: center;
		gap: 0.5rem;
		padding: 0.5rem 0.9rem 0.5rem 0.7rem;
		translate: -50% 0;
		border-radius: 999px;
		background: oklch(0.2 0.04 155 / 0.85);
		color: #eafff2;
		font-size: 0.95rem;
		font-weight: 700;
		white-space: nowrap;
		pointer-events: none;
		transition:
			opacity 200ms ease,
			translate 200ms ease;

		&.gone {
			opacity: 0;
			translate: -50% 6px;
		}
		svg {
			width: 18px;
			height: 18px;
			fill: none;
			stroke: currentColor;
			stroke-width: 2;
			stroke-linecap: round;
			stroke-linejoin: round;
		}
	}

	.controls {
		display: flex;
		flex-wrap: wrap;
		align-items: center;
		gap: 0.75rem 2rem;
		margin-top: 1rem;
		transition: opacity 250ms ease;

		&.idle {
			opacity: 0.35;
		}
	}
	.swatch {
		display: flex;
		align-items: center;
		gap: 0.6rem;
		font-family: var(--font-mono);
		font-size: 0.85rem;

		.chip {
			width: 28px;
			height: 28px;
			border: 2px solid oklch(1 0 0 / 0.6);
			border-radius: 50%;
			background: var(--picked);
			transition: background-color 250ms ease;
		}
		output {
			width: 7ch;
		}
	}
	.tolerance {
		display: flex;
		flex: 1 1 14rem;
		align-items: center;
		gap: 0.9rem;
		max-width: 24rem;

		& > :global(:last-child) {
			flex: 1;
			min-width: 0;
		}
	}
	.reset {
		position: relative;
		margin-left: auto;
		padding: 0.5rem 0.9rem;
		overflow: hidden;
		border: 1px solid oklch(from var(--accent) l c h / 0.3);
		border-radius: 999px;
		background: oklch(from var(--accent) l c h / 0.06);
		color: inherit;
		font: inherit;
		font-size: 0.9rem;
		cursor: pointer;
		transition:
			background-color 300ms ease,
			border-color 300ms ease,
			scale 160ms ease,
			translate 160ms ease;

		&:hover {
			transition:
				scale 160ms ease,
				translate 160ms ease;
			background: oklch(from var(--accent) l c h / 0.18);
			border-color: oklch(from var(--accent) l c h / 0.6);
		}
		&:active {
			scale: 0.96;
			translate: 0 1px;
		}
		&:focus-visible {
			outline: 2px solid var(--accent);
			outline-offset: 2px;
		}
	}
</style>
