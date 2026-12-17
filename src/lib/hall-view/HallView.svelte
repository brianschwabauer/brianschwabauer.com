<script lang="ts">
	import { ripple } from '@delightstack/utilities';
	import { Button, ButtonGroup } from '@delightstack/components/actions';
	import { Progress } from '@delightstack/components/feedback';
	import { untrack } from 'svelte';
	import { fade } from 'svelte/transition';
	import { goto } from '$app/navigation';
	import { page } from '$app/state';
	import {
		FLOORS,
		NODES,
		NODE_BY_ID,
		PLAN,
		START,
		panoramaSrc,
		planSrc,
		type HallFloor,
		type HallHotspot,
		type HallNode,
	} from './nodes.ts';
	import { PanoramaRenderer } from './renderer.ts';

	/**
	 * The viewer: the panorama you stand in, and the floor plan you pick a
	 * spot from. Drag (or arrow keys) to look around; click a dot on the plan,
	 * or a hot spot in the panorama, to move.
	 */
	let { accent = '#ff3a3a' }: { accent?: string } = $props();

	const TAU = Math.PI * 2;
	const FADE_MS = 420;
	const TURN_MS = 520;
	/** How far the old view pushes in while you walk toward a hot spot. */
	const PUSH = 0.28;
	const MAX_ZOOM = 2.5;
	/** Arrow keys turn this many degrees a second (less when zoomed in). */
	const KEY_SPEED = 75;
	const FRICTION_MS = 320;
	const DRAG_THRESHOLD = 5;

	const initial_node =
		NODE_BY_ID.get(page.url.searchParams.get('at') ?? '') ??
		NODE_BY_ID.get(START.node) ??
		NODES[0];

	/** Where the visitor asked to be: the highlighted dot, and the URL. */
	let target = $state(initial_node);
	/** The panorama in front. Lags `target` while the next image loads. */
	let shown = $state(initial_node);
	let floor = $state<HallFloor>(initial_node.floor);
	let status = $state<'loading' | 'ready' | 'unsupported' | 'error'>('loading');
	let fading = $state(false);
	let moved = $state(false);
	let dragging = $state(false);

	/** Plan heading at the center of the view, in degrees clockwise from the plan's top. */
	let heading = $state(START.heading);
	let pitch = $state(0);
	let zoom = $state(1);
	/** The view's size in CSS pixels, and the device pixel ratio behind it. */
	let view_w = $state(0);
	let view_h = $state(0);
	let dpr = $state(1);
	let rh_a = $state(2);
	let push_a = $state(1);

	let view_el = $state<HTMLDivElement>();
	let canvas = $state<HTMLCanvasElement>();
	let map_el = $state<HTMLDivElement>();

	let renderer: PanoramaRenderer | null = null;
	let incoming: HallNode | null = null;
	let rh_b = 2;
	let mix = 0;
	let fade_start = 0;
	let nav_token = 0;

	let reduced_motion = false;
	let frame = 0;
	let last_tick = 0;
	let velocity = 0; // degrees per ms, after a flick
	const keys = new Set<string>();
	let key_velocity = 0;
	let turn: { start: number; from: number; delta: number; push: boolean } | null = null;

	const blobs = new Map<string, Promise<Blob>>();

	function fetchBlob(node: HallNode) {
		let blob = blobs.get(node.id);
		if (!blob) {
			blob = fetch(panoramaSrc(node.id)).then((response) => {
				if (!response.ok)
					throw { status: response.status, message: 'Panorama failed to load' };
				return response.blob();
			});
			blob.catch(() => blobs.delete(node.id));
			blobs.set(node.id, blob);
		}
		return blob;
	}

	/** Decoded and, on a GPU that can't hold 6144px, scaled down to fit. */
	async function loadImage(node: HallNode) {
		const bitmap = await createImageBitmap(await fetchBlob(node));
		const max = renderer?.max_texture ?? 4096;
		if (bitmap.width <= max) return bitmap;
		const scaled = await createImageBitmap(bitmap, {
			resizeWidth: max,
			resizeHeight: Math.round((bitmap.height * max) / bitmap.width),
			resizeQuality: 'high',
		});
		bitmap.close();
		return scaled;
	}

	const radiusOverHeight = (image: ImageBitmap) => image.width / (TAU * image.height);
	const wrap360 = (deg: number) => ((deg % 360) + 360) % 360;
	const shortest = (deg: number) => wrap360(deg + 180) - 180;
	const easeOut = (t: number) => 1 - (1 - t) ** 3;

	/** Focal length in CSS pixels that fits the panorama's height at zoom 1. */
	const focal = $derived(zoom * view_h * rh_a * push_a);
	const fov = $derived(
		view_w && focal ? (2 * Math.atan(view_w / 2 / focal) * 180) / Math.PI : 60,
	);

	function maxPitch(rh: number) {
		return Math.max(0, Math.atan(0.5 / rh) - Math.atan(1 / (2 * zoom * rh)));
	}

	function draw() {
		if (!renderer || !canvas) return;
		const h = canvas.height;
		const yaw = (node: HallNode) => wrap360(heading - node.heading) / 360;
		renderer.draw({
			pitch,
			mix,
			a: { yaw: yaw(shown), rh: rh_a, f: zoom * h * rh_a * push_a },
			b: { yaw: yaw(incoming ?? shown), rh: rh_b, f: zoom * h * rh_b },
		});
	}

	function requestFrame() {
		if (!frame) frame = requestAnimationFrame(tick);
	}

	function tick(now: number) {
		frame = 0;
		const dt = last_tick ? Math.min(now - last_tick, 50) : 16;
		last_tick = now;
		let busy = false;

		if (!dragging && Math.abs(velocity) > 0.0005) {
			heading = wrap360(heading + velocity * dt);
			velocity *= Math.exp(-dt / FRICTION_MS);
			busy = true;
		} else if (!dragging) velocity = 0;

		const dir = (keys.has('ArrowRight') ? 1 : 0) - (keys.has('ArrowLeft') ? 1 : 0);
		const lift = (keys.has('ArrowUp') ? 1 : 0) - (keys.has('ArrowDown') ? 1 : 0);
		// Ease into the key's speed and back out, rather than jumping to it.
		const goal = (dir * KEY_SPEED) / zoom / 1000;
		key_velocity += (goal - key_velocity) * Math.min(1, dt / 90);
		if (Math.abs(key_velocity) > 0.0005) {
			heading = wrap360(heading + key_velocity * dt);
			busy = true;
		} else key_velocity = 0;
		if (lift) {
			const limit = maxPitch(rh_a);
			pitch = Math.max(-limit, Math.min(limit, pitch + (lift * 0.0006 * dt) / zoom));
			busy = true;
		}

		if (turn) {
			const p = Math.min(1, (now - turn.start) / TURN_MS);
			heading = wrap360(turn.from + turn.delta * easeOut(p));
			push_a = turn.push ? 1 + PUSH * easeOut(p) : 1;
			// Keep the push held until the next image is in and fading.
			if (p < 1 || incoming) busy = true;
		}

		if (incoming) {
			mix = Math.min(1, (now - fade_start) / FADE_MS);
			if (mix >= 1) finishFade();
			else busy = true;
		}

		draw();
		if (busy || keys.size) requestFrame();
		else last_tick = 0;
	}

	function finishFade() {
		if (!incoming || !renderer) return;
		renderer.swap();
		shown = incoming;
		rh_a = rh_b;
		incoming = null;
		mix = 0;
		push_a = 1;
		turn = null;
		fading = false;
		pitch = Math.max(-maxPitch(rh_a), Math.min(maxPitch(rh_a), pitch));
	}

	/** Move to a node. From a hot spot, turn toward it and walk in. */
	function go(node: HallNode, toward?: number) {
		moved = true;
		if (node.id === target.id) return;
		target = node;
		floor = node.floor;
		const url = new URL(page.url.href);
		url.searchParams.set('at', node.id);
		// Rejects only before the router is up; the URL is cosmetic, so fall back.
		goto(url, { shallow: true, replace: true, state: page.state }).catch(() =>
			history.replaceState(history.state, '', url),
		);
		if (!renderer) return;

		if (toward !== undefined && !reduced_motion) {
			velocity = 0;
			turn = {
				start: performance.now(),
				from: heading,
				delta: shortest(toward - heading),
				push: true,
			};
			requestFrame();
		} else if (toward !== undefined) heading = wrap360(toward);

		const token = ++nav_token;
		loadImage(node)
			.then((image) => {
				if (token !== nav_token || !renderer) return image.close();
				if (incoming) finishFade();
				renderer.upload(1, image);
				rh_b = radiusOverHeight(image);
				image.close();
				incoming = node;
				fading = true;
				fade_start = performance.now();
				status = 'ready';
				requestFrame();
			})
			.catch((e) => {
				console.error('Hall View: panorama failed', e);
				if (token !== nav_token) return;
				status = 'error';
				turn = null;
				push_a = 1;
				requestFrame();
			});
	}

	function hotspotHeading(node: HallNode, spot: HallHotspot) {
		return wrap360(node.heading + spot.yaw * 360);
	}

	// Set up WebGL and show the first panorama.
	$effect(() => {
		const el = canvas;
		if (!el) return;
		reduced_motion = matchMedia('(prefers-reduced-motion: reduce)').matches;
		try {
			renderer = new PanoramaRenderer(el);
		} catch (e) {
			console.error('Hall View: no WebGL 2', e);
			status = 'unsupported';
			return;
		}
		const token = ++nav_token;
		loadImage(untrack(() => shown))
			.then((image) => {
				if (token !== nav_token || !renderer) return image.close();
				renderer.upload(0, image);
				rh_a = radiusOverHeight(image);
				image.close();
				status = 'ready';
				requestFrame();
			})
			.catch((e) => {
				console.error('Hall View: panorama failed', e);
				if (token === nav_token) status = 'error';
			});
		return () => {
			cancelAnimationFrame(frame);
			frame = 0;
			renderer?.destroy();
			renderer = null;
		};
	});

	// Drawing buffer at device resolution.
	$effect(() => {
		const el = canvas;
		if (!el) return;
		const observer = new ResizeObserver(([entry]) => {
			const box = entry.devicePixelContentBoxSize?.[0];
			const w = box
				? box.inlineSize
				: Math.round(entry.contentRect.width * devicePixelRatio);
			const h = box
				? box.blockSize
				: Math.round(entry.contentRect.height * devicePixelRatio);
			view_w = entry.contentRect.width;
			view_h = entry.contentRect.height;
			dpr = view_w ? w / view_w : devicePixelRatio;
			if (el.width !== w || el.height !== h) {
				el.width = w;
				el.height = h;
			}
			requestFrame();
		});
		observer.observe(el);
		return () => observer.disconnect();
	});

	// Trackpad: a pinch (ctrl + wheel) zooms, a sideways swipe turns. A plain
	// vertical wheel is left alone so the page still scrolls past the viewer.
	$effect(() => {
		const el = view_el;
		if (!el) return;
		const onWheel = (e: WheelEvent) => {
			if (status !== 'ready') return;
			if (e.ctrlKey) {
				e.preventDefault();
				setZoom(zoom * Math.exp(-e.deltaY * 0.01));
			} else if (Math.abs(e.deltaX) > Math.abs(e.deltaY)) {
				e.preventDefault();
				moved = true;
				velocity = 0;
				turn = null;
				heading = wrap360(heading + (e.deltaX / focal) * (180 / Math.PI));
				requestFrame();
			}
		};
		el.addEventListener('wheel', onWheel, { passive: false });
		return () => el.removeEventListener('wheel', onWheel);
	});

	function setZoom(value: number) {
		zoom = Math.max(1, Math.min(MAX_ZOOM, value));
		const limit = maxPitch(rh_a);
		pitch = Math.max(-limit, Math.min(limit, pitch));
		requestFrame();
	}

	// --- Dragging, flicking and pinching -------------------------------------

	const pointers = new Map<number, { x: number; y: number }>();
	let press: { x: number; y: number; id: number } | null = null;
	let pinch: { distance: number; zoom: number } | null = null;
	let samples: { t: number; heading: number }[] = [];

	function pinchDistance() {
		const [a, b] = [...pointers.values()];
		return Math.hypot(a.x - b.x, a.y - b.y);
	}

	function onPointerDown(e: PointerEvent) {
		if (status !== 'ready' || (e.pointerType === 'mouse' && e.button !== 0)) return;
		pointers.set(e.pointerId, { x: e.clientX, y: e.clientY });
		velocity = 0;
		if (pointers.size === 1) {
			press = { x: e.clientX, y: e.clientY, id: e.pointerId };
			samples = [{ t: e.timeStamp, heading }];
		} else if (pointers.size === 2) {
			// Capture both fingers now, so a pinch doesn't lose either.
			for (const id of pointers.keys()) view_el?.setPointerCapture(id);
			dragging = true;
			pinch = { distance: pinchDistance(), zoom };
		}
	}

	function onPointerMove(e: PointerEvent) {
		const prev = pointers.get(e.pointerId);
		if (!prev) return;
		const point = { x: e.clientX, y: e.clientY };
		pointers.set(e.pointerId, point);

		if (pinch && pointers.size >= 2) {
			setZoom((pinch.zoom * pinchDistance()) / pinch.distance);
			return;
		}
		if (!dragging) {
			if (!press || Math.hypot(point.x - press.x, point.y - press.y) < DRAG_THRESHOLD)
				return;
			// Only now take the pointer: a tap that never moves stays a click on
			// the hot spot or button under it.
			view_el?.setPointerCapture(e.pointerId);
			dragging = true;
			moved = true;
			turn = null;
		}
		const dx = point.x - prev.x;
		const dy = point.y - prev.y;
		heading = wrap360(heading - (dx / focal) * (180 / Math.PI));
		if (zoom > 1) {
			const limit = maxPitch(rh_a);
			pitch = Math.max(-limit, Math.min(limit, pitch + dy / focal));
		}
		samples.push({ t: e.timeStamp, heading });
		while (samples.length > 2 && e.timeStamp - samples[0].t > 90) samples.shift();
		requestFrame();
	}

	function onPointerUp(e: PointerEvent) {
		if (!pointers.delete(e.pointerId)) return;
		if (pointers.size >= 2) return;
		if (pinch) {
			pinch = null;
			// The finger left on the glass carries on dragging from here.
			const [rest] = pointers.entries();
			if (rest) {
				press = { x: rest[1].x, y: rest[1].y, id: rest[0] };
				samples = [{ t: e.timeStamp, heading }];
				return;
			}
		}
		if (pointers.size) return;
		if (dragging && e.type === 'pointerup' && samples.length > 1) {
			const first = samples[0];
			const age = e.timeStamp - first.t;
			const last = samples[samples.length - 1];
			// A finger that stopped before letting go doesn't fling.
			if (age > 0 && e.timeStamp - last.t < 60) {
				velocity = shortest(last.heading - first.heading) / age;
			}
		}
		dragging = false;
		press = null;
		requestFrame();
	}

	function onKeydown(e: KeyboardEvent) {
		if (e.metaKey || e.ctrlKey || e.altKey || status !== 'ready') return;
		if (
			e.key === 'ArrowLeft' ||
			e.key === 'ArrowRight' ||
			e.key === 'ArrowUp' ||
			e.key === 'ArrowDown'
		) {
			e.preventDefault();
			moved = true;
			turn = null;
			keys.add(e.key);
			requestFrame();
		} else if (e.key === '+' || e.key === '=') {
			e.preventDefault();
			setZoom(zoom * 1.25);
		} else if (e.key === '-' || e.key === '_') {
			e.preventDefault();
			setZoom(zoom / 1.25);
		}
	}

	function onKeyup(e: KeyboardEvent) {
		keys.delete(e.key);
	}

	// --- Hot spots in the panorama --------------------------------------------

	/** Where a point on the panorama lands in the view, in CSS pixels. */
	function project(u: number, v: number) {
		let d = u - wrap360(heading - shown.heading) / 360;
		d -= Math.round(d);
		const theta = Math.max(-1.45, Math.min(1.45, d * TAU));
		const rise = (0.5 - v) / rh_a;
		const c = Math.cos(pitch);
		const s = Math.sin(pitch);
		const ahead = s * rise + c * Math.cos(theta);
		if (ahead < 0.05) return null;
		const k = focal / ahead;
		return {
			x: view_w / 2 + k * Math.sin(theta),
			y: view_h / 2 - k * (c * rise - s * Math.cos(theta)),
			behind: Math.abs(d * TAU) > Math.PI / 2,
		};
	}

	const markers = $derived.by(() => {
		if (!view_w || status !== 'ready') return [];
		return shown.hotspots.flatMap((spot) => {
			const to = NODE_BY_ID.get(spot.to);
			const mid = (spot.top + spot.bottom) / 2;
			const center = project(spot.yaw, mid);
			if (!to || !center || center.behind) return [];
			if (center.x < -40 || center.x > view_w + 40) return [];
			const left = project(spot.yaw - spot.span / 2, mid);
			const right = project(spot.yaw + spot.span / 2, mid);
			const top = project(spot.yaw, spot.top);
			const bottom = project(spot.yaw, spot.bottom);
			if (!left || !right || !top || !bottom) return [];
			const x0 = Math.max(-20, left.behind ? -20 : left.x);
			const x1 = Math.min(view_w + 20, right.behind ? view_w + 20 : right.x);
			const y0 = Math.max(-20, top.y);
			const y1 = Math.min(view_h + 20, bottom.y);
			const w = Math.max(24, x1 - x0);
			const h = Math.max(24, y1 - y0);
			return [
				{
					spot,
					to,
					x: (x0 + x1) / 2 - w / 2,
					y: (y0 + y1) / 2 - h / 2,
					w,
					h,
					puck_x: center.x - ((x0 + x1) / 2 - w / 2),
					puck_y: center.y - ((y0 + y1) / 2 - h / 2),
					stairs: to.floor !== shown.floor ? Math.sign(to.floor - shown.floor) : 0,
				},
			];
		});
	});

	// --- The floor plan --------------------------------------------------------

	const floor_nodes = $derived(NODES.filter((node) => node.floor === floor));

	// Keep the current dot in sight when the plan is wider than the screen.
	let map_ready = false;
	$effect(() => {
		const id = target.id;
		const shown_floor = floor;
		const el = map_el;
		if (!el || shown_floor !== target.floor) return;
		const dot = el.querySelector<HTMLElement>(`[data-node="${CSS.escape(id)}"]`);
		if (!dot) return;
		const box = el.getBoundingClientRect();
		const spot = dot.getBoundingClientRect();
		const margin = 48;
		if (spot.left >= box.left + margin && spot.right <= box.right - margin && map_ready)
			return;
		el.scrollTo({
			left: el.scrollLeft + spot.left - box.left - box.width / 2,
			behavior: map_ready && !reduced_motion ? 'smooth' : 'instant',
		});
		map_ready = true;
	});

	const prefetch = (node: HallNode) => {
		if (node.id !== shown.id) fetchBlob(node).catch(() => {});
	};
</script>

<div class="hall-view" style:--accent={accent}>
	<!-- The panorama takes keyboard focus and its arrow keys, the way an ARIA
	     application region is meant to; Svelte's lint counts `application` as
	     non-interactive. -->
	<!-- svelte-ignore a11y_no_noninteractive_tabindex, a11y_no_noninteractive_element_interactions -->
	<div
		bind:this={view_el}
		class="view"
		class:dragging
		class:zoomed={zoom > 1}
		role="application"
		aria-roledescription="panorama"
		aria-label="Panorama at {shown.id}, floor {shown.floor}. Drag or use the arrow keys to look around, plus and minus to zoom."
		tabindex="0"
		onkeydown={onKeydown}
		onkeyup={onKeyup}
		onblur={() => keys.clear()}
		onpointerdown={onPointerDown}
		onpointermove={onPointerMove}
		onpointerup={onPointerUp}
		onpointercancel={onPointerUp}
		oncontextmenu={(e) => e.preventDefault()}>
		<canvas bind:this={canvas}></canvas>

		<div class="markers" class:hidden={fading}>
			{#each markers as marker (marker.spot.to)}
				<div
					class="marker"
					style:translate="{marker.x}px {marker.y}px"
					style:width="{marker.w}px"
					style:height="{marker.h}px"
					style:--puck-x="{marker.puck_x}px"
					style:--puck-y="{marker.puck_y}px">
					<span class="region" aria-hidden="true"></span>
					<button
						class="puck"
						aria-label={marker.spot.label
							? `Go to ${marker.spot.label}`
							: `Walk to ${marker.to.id}`}
						onpointerenter={() => prefetch(marker.to)}
						onfocus={() => prefetch(marker.to)}
						onclick={() => go(marker.to, hotspotHeading(shown, marker.spot))}
						{@attach ripple()}>
						<svg viewBox="0 0 24 24" aria-hidden="true">
							{#if marker.stairs}
								<path
									d={marker.stairs > 0 ? 'M5 18h4v-4h4v-4h4V6h2' : 'M5 6h4v4h4v4h4v4h2'}
									fill="none"
									stroke="currentColor"
									stroke-width="2"
									stroke-linecap="round"
									stroke-linejoin="round" />
							{:else}
								<path
									d="M6 15l6-6 6 6"
									fill="none"
									stroke="currentColor"
									stroke-width="2.4"
									stroke-linecap="round"
									stroke-linejoin="round" />
							{/if}
						</svg>
					</button>
					{#if marker.spot.label}
						<span class="label" aria-hidden="true">{marker.spot.label}</span>
					{/if}
				</div>
			{/each}
		</div>

		{#if status === 'ready' && !moved}
			<p class="hint" aria-hidden="true" out:fade={{ duration: 250 }}>
				Drag to look around
			</p>
		{/if}

		{#if status === 'loading' || (status === 'ready' && target.id !== shown.id)}
			<div class="spinner" aria-hidden="true">
				<Progress size="0" color="#fff" />
			</div>
		{:else if status === 'unsupported'}
			<p class="note">This browser can't draw the panorama (it needs WebGL 2).</p>
		{:else if status === 'error'}
			<p class="note">
				Couldn't load this panorama. Pick another spot on the map, or reload.
			</p>
		{/if}
	</div>

	<section class="map-section" aria-label="Floor plan">
		<div class="floors">
			<ButtonGroup bind:value={floor} size="0">
				{#each FLOORS as option (option)}
					<Button value={option}>Floor {option}</Button>
				{/each}
			</ButtonGroup>
		</div>

		<div class="map" bind:this={map_el}>
			<div class="plan">
				{#if floor !== 2}
					<img
						class="ghost"
						src={planSrc(2)}
						alt=""
						width="1992"
						height="960"
						decoding="async" />
				{/if}
				{#each FLOORS as option (option)}
					<img
						class="floor-art"
						class:current={option === floor}
						src={planSrc(option)}
						alt={option === floor ? `Floor ${option} plan` : ''}
						width="1992"
						height="960"
						decoding="async" />
				{/each}

				{#key floor}
					<div class="dots">
						{#each floor_nodes as node (node.id)}
							{@const here = node.id === target.id}
							<button
								class="dot"
								class:here
								data-node={node.id}
								style:left="{(node.x / PLAN.width) * 100}%"
								style:top="{(node.y / PLAN.height) * 100}%"
								aria-label="Stand at {node.id}"
								aria-current={here ? 'location' : undefined}
								onpointerenter={() => prefetch(node)}
								onfocus={() => prefetch(node)}
								onclick={() => go(node)}
								{@attach ripple()}>
								{#if here}
									<span
										class="cone"
										style:--from="{heading - fov / 2}deg"
										style:--fov="{fov}deg"
										aria-hidden="true">
									</span>
								{/if}
								<span class="pip" aria-hidden="true"></span>
							</button>
						{/each}
					</div>
				{/key}
			</div>
		</div>
	</section>
</div>

<style>
	.hall-view {
		display: grid;
		gap: var(--space-5);
		color: #f2f2f2;
		user-select: none;
		-webkit-user-select: none;
		-webkit-touch-callout: none;
	}

	/* ---- Panorama ---- */

	.view {
		position: relative;
		width: 100%;
		aspect-ratio: 2.4;
		max-height: 64svh;
		overflow: hidden;
		background: #000;
		outline: 1px solid oklch(from var(--accent) l c h / 0.25);
		cursor: grab;
		/* Sideways drags turn; vertical swipes still scroll the page. */
		touch-action: pan-y;
		&.zoomed {
			touch-action: none;
		}
		&.dragging {
			cursor: grabbing;
		}
		&:focus-visible {
			outline: 2px solid var(--accent);
			outline-offset: 3px;
		}
	}

	canvas {
		position: absolute;
		inset: 0;
		width: 100%;
		height: 100%;
		display: block;
	}

	.markers {
		position: absolute;
		inset: 0;
		pointer-events: none;
		transition: opacity 260ms ease;
		&.hidden {
			opacity: 0;
			transition-duration: 120ms;
		}
	}

	/* A hot spot's area in the panorama. Only its puck takes clicks, so a
	   stray click on a wide doorway never walks you off; the area lights up
	   while the puck is hovered. */
	.marker {
		position: absolute;
		left: 0;
		top: 0;
	}

	.region {
		--radius: 10px;
		position: absolute;
		inset: 0;
		border: 1px solid transparent;
		border-radius: var(--radius);
		transition:
			background-color 300ms ease,
			border-color 300ms ease;
		.marker:has(.puck:hover, .puck:focus-visible) & {
			transition-duration: 0s;
			background: oklch(from var(--accent) l c h / 0.05);
			border-color: oklch(from var(--accent) l c h / 0.5);
		}
	}
	@supports (corner-shape: squircle) {
		.region {
			corner-shape: squircle;
			border-radius: calc(var(--radius) * 2);
		}
	}

	.puck {
		position: absolute;
		left: var(--puck-x);
		top: var(--puck-y);
		translate: -50% -50%;
		display: grid;
		place-items: center;
		width: 36px;
		height: 36px;
		padding: 0;
		border-radius: 50%;
		border: 1.5px solid rgb(255 255 255 / 0.9);
		background: rgb(0 0 0 / 0.55);
		backdrop-filter: blur(6px);
		color: #fff;
		cursor: pointer;
		pointer-events: auto;
		overflow: hidden;
		/* Keeps the ripple (z-index -1) inside the puck, above the canvas. */
		isolation: isolate;
		transition:
			background-color 300ms ease,
			border-color 300ms ease,
			translate 160ms ease,
			scale 160ms ease;
		svg {
			width: 18px;
			height: 18px;
		}
		.dragging & {
			cursor: grabbing;
		}
		&:hover {
			transition:
				translate 160ms ease,
				scale 160ms ease;
			background: var(--accent);
			border-color: #fff;
			scale: 1.08;
		}
		&:focus-visible {
			outline: 2px solid var(--accent);
			outline-offset: 3px;
		}
		&:active {
			scale: 0.92;
			translate: -50% calc(-50% + 2px);
		}
	}

	.label {
		position: absolute;
		left: var(--puck-x);
		top: calc(var(--puck-y) + 26px);
		translate: -50% -3px;
		padding: 3px 8px;
		border-radius: 6px;
		background: rgb(0 0 0 / 0.75);
		font-family: var(--font-mono);
		font-size: 0.7rem;
		letter-spacing: 0.06em;
		white-space: nowrap;
		pointer-events: none;
		opacity: 0;
		transition:
			opacity 250ms ease,
			translate 250ms ease;
		.marker:has(.puck:hover, .puck:focus-visible) & {
			transition: translate 160ms ease;
			opacity: 1;
			translate: -50% 0;
		}
	}

	.hint {
		position: absolute;
		left: 50%;
		bottom: var(--space-4);
		translate: -50% 0;
		margin: 0;
		padding: 6px 14px;
		border-radius: 999px;
		background: rgb(0 0 0 / 0.6);
		backdrop-filter: blur(8px);
		font-family: var(--font-mono);
		font-size: 0.75rem;
		letter-spacing: 0.08em;
		white-space: nowrap;
		color: rgb(255 255 255 / 0.85);
		pointer-events: none;
		animation: hint-in 600ms 400ms cubic-bezier(0.25, 1, 0.5, 1) backwards;
	}
	@keyframes hint-in {
		from {
			opacity: 0;
			translate: -50% 6px;
		}
	}

	.spinner {
		position: absolute;
		top: var(--space-3);
		right: var(--space-3);
		display: grid;
		padding: 6px;
		border-radius: 50%;
		background: rgb(0 0 0 / 0.5);
		pointer-events: none;
		/* Quick loads never flash a spinner. */
		animation: fade-in 200ms 250ms ease backwards;
	}
	@keyframes fade-in {
		from {
			opacity: 0;
		}
	}

	.note {
		position: absolute;
		inset: 0;
		display: grid;
		place-items: center;
		margin: 0;
		padding: var(--space-4);
		text-align: center;
		background: rgb(0 0 0 / 0.7);
		color: #fff;
	}

	/* ---- Floor plan ---- */

	.map-section {
		display: grid;
		gap: var(--space-3);
		width: min(100%, 64rem);
		margin-inline: auto;
	}

	.floors {
		--color-action: var(--accent);
		display: flex;
		justify-content: center;
	}

	.map {
		overflow-x: auto;
		overflow-y: clip;
		scrollbar-width: none;
		&::-webkit-scrollbar {
			display: none;
		}
	}

	.plan {
		position: relative;
		aspect-ratio: 830 / 400;
		min-width: 48rem;
	}

	img {
		position: absolute;
		inset: 0;
		width: 100%;
		height: 100%;
		pointer-events: none;
	}
	.ghost {
		opacity: 0.1;
	}
	.floor-art {
		opacity: 0;
		transition: opacity 200ms ease;
		&.current {
			opacity: 0.55;
		}
	}

	.dots {
		position: absolute;
		inset: 0;
		animation: fade-in 220ms cubic-bezier(0.25, 1, 0.5, 1);
	}

	.dot {
		position: absolute;
		width: 26px;
		height: 26px;
		margin: -13px 0 0 -13px;
		padding: 0;
		border: 0;
		border-radius: 50%;
		background: transparent;
		cursor: pointer;
		isolation: isolate;
		display: grid;
		place-items: center;
		transition: translate 160ms ease;
		&:hover {
			z-index: 2;
			.pip {
				transition: scale 160ms ease;
				background: var(--accent);
				scale: 1.35;
			}
		}
		&:active {
			translate: 0 1px;
			.pip {
				scale: 0.85;
			}
		}
		&:focus-visible {
			outline: 2px solid var(--accent);
			outline-offset: 1px;
		}
		&.here {
			z-index: 1;
			.pip {
				background: var(--accent);
				border-color: #fff;
				scale: 1.25;
			}
		}
	}

	.pip {
		position: relative;
		width: 12px;
		height: 12px;
		border-radius: 50%;
		background: oklch(0.93 0.02 40);
		border: 2px solid #111;
		transition:
			background-color 300ms ease,
			scale 160ms ease;
	}

	/* Which way you're facing, and how wide: a wedge that fades out with
	   distance along an eased curve. */
	.cone {
		position: absolute;
		left: 50%;
		top: 50%;
		width: 132px;
		height: 132px;
		translate: -50% -50%;
		border-radius: 50%;
		pointer-events: none;
		background: conic-gradient(
			from var(--from),
			oklch(from var(--accent) l c h / 0.6) 0deg var(--fov),
			transparent var(--fov)
		);
		mask-image: radial-gradient(
			closest-side,
			rgb(0 0 0 / 1) 0%,
			rgb(0 0 0 / 0.987) 6%,
			rgb(0 0 0 / 0.951) 12%,
			rgb(0 0 0 / 0.896) 18%,
			rgb(0 0 0 / 0.825) 24%,
			rgb(0 0 0 / 0.741) 30%,
			rgb(0 0 0 / 0.648) 36%,
			rgb(0 0 0 / 0.55) 42%,
			rgb(0 0 0 / 0.45) 49%,
			rgb(0 0 0 / 0.352) 56%,
			rgb(0 0 0 / 0.259) 63%,
			rgb(0 0 0 / 0.175) 71%,
			rgb(0 0 0 / 0.104) 79%,
			rgb(0 0 0 / 0.049) 87%,
			rgb(0 0 0 / 0.013) 94%,
			rgb(0 0 0 / 0) 100%
		);
	}

	@media (max-width: 640px) {
		.view {
			aspect-ratio: 1.6;
		}
	}

	@media (max-width: 48rem) {
		/* The plan scrolls sideways here; its edges dissolve to say so. */
		.map {
			margin-inline: calc(var(--space-3) * -1);
			padding-inline: var(--space-3);
			--fade: 32px;
			mask-image:
				linear-gradient(
					to right,
					rgb(0 0 0 / 0) 0,
					rgb(0 0 0 / 0.013) calc(var(--fade) * 0.056),
					rgb(0 0 0 / 0.049) calc(var(--fade) * 0.124),
					rgb(0 0 0 / 0.104) calc(var(--fade) * 0.2),
					rgb(0 0 0 / 0.175) calc(var(--fade) * 0.283),
					rgb(0 0 0 / 0.259) calc(var(--fade) * 0.37),
					rgb(0 0 0 / 0.352) calc(var(--fade) * 0.46),
					rgb(0 0 0 / 0.45) calc(var(--fade) * 0.55),
					rgb(0 0 0 / 0.55) calc(var(--fade) * 0.637),
					rgb(0 0 0 / 0.648) calc(var(--fade) * 0.72),
					rgb(0 0 0 / 0.741) calc(var(--fade) * 0.796),
					rgb(0 0 0 / 0.825) calc(var(--fade) * 0.864),
					rgb(0 0 0 / 0.896) calc(var(--fade) * 0.92),
					rgb(0 0 0 / 0.951) calc(var(--fade) * 0.963),
					rgb(0 0 0 / 0.987) calc(var(--fade) * 0.99),
					#000 var(--fade)
				),
				linear-gradient(
					to left,
					rgb(0 0 0 / 0) 0,
					rgb(0 0 0 / 0.013) calc(var(--fade) * 0.056),
					rgb(0 0 0 / 0.049) calc(var(--fade) * 0.124),
					rgb(0 0 0 / 0.104) calc(var(--fade) * 0.2),
					rgb(0 0 0 / 0.175) calc(var(--fade) * 0.283),
					rgb(0 0 0 / 0.259) calc(var(--fade) * 0.37),
					rgb(0 0 0 / 0.352) calc(var(--fade) * 0.46),
					rgb(0 0 0 / 0.45) calc(var(--fade) * 0.55),
					rgb(0 0 0 / 0.55) calc(var(--fade) * 0.637),
					rgb(0 0 0 / 0.648) calc(var(--fade) * 0.72),
					rgb(0 0 0 / 0.741) calc(var(--fade) * 0.796),
					rgb(0 0 0 / 0.825) calc(var(--fade) * 0.864),
					rgb(0 0 0 / 0.896) calc(var(--fade) * 0.92),
					rgb(0 0 0 / 0.951) calc(var(--fade) * 0.963),
					rgb(0 0 0 / 0.987) calc(var(--fade) * 0.99),
					#000 var(--fade)
				);
			mask-composite: intersect;
		}
	}

	@media (prefers-reduced-motion: reduce) {
		.hint,
		.dots {
			animation-name: fade-in;
		}
	}
</style>
