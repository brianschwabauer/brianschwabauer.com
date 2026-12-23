<script lang="ts">
	/**
	 * The Exposure robot, unfolding with the scroll. Drag to spin it; hold the
	 * button to do what the film does, and pour light on it until it gives up.
	 *
	 * Fills its positioned ancestor. three.js and the model load when the scene
	 * comes near the screen and are let go again once it is well past, so a phone
	 * only ever holds one 3D scene.
	 */
	import { untrack } from 'svelte';
	import { ripple } from '@delightstack/utilities';
	import ScrubVideo from './ScrubVideo.svelte';
	import type { RobotMood, RobotStage } from '../robot-stage.ts';
	import { whenScrollRests } from '../scroll-rest.ts';

	let {
		progress,
	}: {
		/** Scroll through the pin, 0–1. */
		progress: number;
	} = $props();

	const VIDEO =
		'https://cdn.brianschwabauer.com/media/2011-03-01_exposure-animated_on_transparent_background_camera_robot_transforms_from_camera_to_robot';

	let host = $state<HTMLElement>();
	let canvas = $state<HTMLCanvasElement>();
	let stage = $state.raw<RobotStage>();
	/** Within reach of the screen: worth loading. */
	let near = $state(false);
	let on_screen = $state(false);
	/** No WebGL (or no model): the original render plays instead. */
	let failed = $state(false);
	let mood = $state<RobotMood>('folded');
	let holding = $state(false);

	$effect(() => {
		if (!host) return;
		const loader = new IntersectionObserver(([entry]) => (near = entry.isIntersecting), {
			rootMargin: '150% 0px',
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
		if (!near || !canvas || failed) return;
		const target = canvas;
		let left = false;
		let created: RobotStage | undefined;
		let cancelWait = () => {};
		// Downloaded right away, built when the page is next at rest.
		const rest = new Promise<void>((resolve) => {
			cancelWait = whenScrollRests(resolve);
		});
		import('../robot-stage.ts')
			.then(async ({ createRobotStage, loadModel }) => {
				await Promise.all([loadModel(), rest]);
				if (left) return;
				return createRobotStage({
					canvas: target,
					still: matchMedia('(prefers-reduced-motion: reduce)').matches,
					onExposure: (exposure) =>
						host?.style.setProperty('--exposure', exposure.toFixed(4)),
					onMood: (next) => {
						mood = next;
						if (next === 'burnt') holding = false;
					},
				});
			})
			.then((made) => {
				if (!made) return;
				if (left) return made.destroy();
				created = made;
				stage = made;
			})
			.catch(() => {
				if (!left) failed = true;
			});
		return () => {
			left = true;
			cancelWait();
			created?.destroy();
			stage = undefined;
			untrack(() => (holding = false));
		};
	});

	$effect(() => stage?.setProgress(progress));
	$effect(() => stage?.setVisible(on_screen));
	$effect(() => stage?.setHolding(holding));

	const ready = $derived(mood === 'standing' && !!stage);

	function press(e: PointerEvent & { currentTarget: HTMLButtonElement }) {
		if (e.button !== 0) return;
		e.currentTarget.setPointerCapture(e.pointerId);
		holding = true;
	}
	function keydown(e: KeyboardEvent) {
		if (e.key !== ' ' && e.key !== 'Enter') return;
		e.preventDefault();
		holding = true;
	}
	const release = () => (holding = false);
</script>

<div class="robot-stage" class:live={stage} bind:this={host}>
	{#if failed}
		<ScrubVideo
			src="{VIDEO}.webm"
			reverseSrc="{VIDEO}-reverse.webm"
			{progress}
			ariaLabel="Camera transforming into a robot, scrubbed by scroll"
			class="robot-video" />
	{:else}
		<div class="flare" aria-hidden="true"></div>
		<!-- A released WebGL canvas can't be used again, so each visit gets its own. -->
		{#key near}
			<canvas
				bind:this={canvas}
				aria-label="The camera robot from Exposure in 3D, unfolding from a camcorder as you scroll">
			</canvas>
		{/key}
		<div class="controls" class:ready data-md="skip">
			<button
				type="button"
				disabled={!ready}
				class:holding
				onpointerdown={press}
				onpointerup={release}
				onpointercancel={release}
				onkeydown={keydown}
				onkeyup={release}
				onblur={release}
				oncontextmenu={(e) => e.preventDefault()}
				{@attach ripple({ enabled: ready })}>
				<span class="fill" aria-hidden="true"></span>
				<svg viewBox="0 0 24 24" aria-hidden="true">
					<circle cx="12" cy="12" r="4.2" />
					<path
						d="M12 2.5v3M12 18.5v3M2.5 12h3M18.5 12h3M5.3 5.3l2.1 2.1M16.6 16.6l2.1 2.1M18.7 5.3l-2.1 2.1M7.4 16.6l-2.1 2.1" />
				</svg>
				Hold to overexpose
			</button>
		</div>
	{/if}
</div>

<style>
	.robot-stage {
		--exposure: 0;
		position: absolute;
		inset: 0;
	}
	canvas {
		position: absolute;
		inset: 0;
		width: 100%;
		height: 100%;
		opacity: 0;
		cursor: grab;
		pointer-events: auto;
		touch-action: pan-y;
		-webkit-tap-highlight-color: transparent;
		transition: opacity 500ms ease;

		.live & {
			opacity: 1;
		}
		&:global([data-grabbing]) {
			cursor: grabbing;
		}
	}

	/* The room filling with light behind it. One ramp, driven by the exposure. */
	.flare {
		position: absolute;
		inset: -10%;
		opacity: calc(var(--exposure) * var(--exposure));
		background: radial-gradient(
			closest-side,
			oklch(0.99 0.02 95 / 0.95) 0%,
			oklch(0.99 0.02 95 / 0.93) 12%,
			oklch(0.98 0.025 95 / 0.86) 24%,
			oklch(0.97 0.03 92 / 0.72) 36%,
			oklch(0.96 0.035 90 / 0.54) 48%,
			oklch(0.95 0.04 88 / 0.35) 60%,
			oklch(0.94 0.045 86 / 0.19) 71%,
			oklch(0.93 0.05 84 / 0.08) 82%,
			oklch(0.92 0.05 82 / 0.02) 92%,
			oklch(0.92 0.05 82 / 0) 100%
		);
		pointer-events: none;
	}

	.controls {
		position: absolute;
		inset: auto 0 clamp(1.5rem, 5svh, 3.5rem);
		display: flex;
		justify-content: center;
		opacity: 0;
		translate: 0 8px;
		transition:
			opacity 180ms ease-in,
			translate 180ms ease-in;

		/* A phone's navigation bar floats over the bottom of the screen. */
		@media (max-width: 768px) {
			bottom: 13svh;
		}
		&.ready {
			opacity: 1;
			translate: 0 0;
			transition:
				opacity 320ms cubic-bezier(0.25, 1, 0.5, 1),
				translate 320ms cubic-bezier(0.25, 1, 0.5, 1);
		}
	}
	button {
		position: relative;
		display: inline-flex;
		align-items: center;
		gap: 0.6rem;
		padding: 0.75rem 1.25rem 0.75rem 1rem;
		overflow: hidden;
		border: 1px solid oklch(1 0 0 / 0.18);
		border-radius: 999px;
		background: oklch(0.2 0.05 285 / 0.72);
		backdrop-filter: blur(8px);
		color: oklch(0.96 0.01 285);
		font: inherit;
		font-size: 0.95rem;
		font-weight: 700;
		cursor: pointer;
		pointer-events: auto;
		touch-action: none;
		user-select: none;
		-webkit-user-select: none;
		-webkit-touch-callout: none;
		transition:
			background-color 300ms ease,
			border-color 300ms ease,
			scale 200ms cubic-bezier(0.25, 1, 0.5, 1),
			translate 200ms cubic-bezier(0.25, 1, 0.5, 1);

		&:hover {
			transition:
				scale 200ms cubic-bezier(0.25, 1, 0.5, 1),
				translate 200ms cubic-bezier(0.25, 1, 0.5, 1);
			background: oklch(0.3 0.09 285 / 0.85);
			border-color: oklch(1 0 0 / 0.34);
		}
		&:active,
		&.holding {
			scale: 0.97;
			translate: 0 1px;
		}
		&:disabled {
			cursor: default;
			pointer-events: none;
		}
		&:focus-visible {
			outline: 2px solid #00d6ff;
			outline-offset: 3px;
		}
		svg {
			width: 20px;
			height: 20px;
			fill: none;
			stroke: currentColor;
			stroke-width: 2;
			stroke-linecap: round;
			stroke-linejoin: round;
		}
		/* How much light it has taken. The text sits over it in both states, so it
		   stays a tint rather than a solid. */
		.fill {
			position: absolute;
			inset: 0;
			z-index: -1;
			transform-origin: left;
			scale: var(--exposure) 1;
			background: oklch(0.82 0.13 88 / 0.5);
		}
	}

	/* The original render, for a browser without WebGL. Its alpha only covers part
	   of a 16:9 frame, left of center, so the frame is oversized and offset. */
	.robot-stage :global(.robot-video) {
		width: 100%;
		height: 100%;
	}
	.robot-stage :global(.robot-video video) {
		--frame: min(230svh, 185cqw);
		width: var(--frame);
		height: calc(var(--frame) * 9 / 16);
		left: calc(50% - var(--frame) * 0.36);
		top: calc(50% - var(--frame) * 0.287);
	}
</style>
