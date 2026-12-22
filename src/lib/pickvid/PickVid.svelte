<script lang="ts">
	import { ripple } from '@delightstack/utilities';
	import { onMount, untrack } from 'svelte';
	import { fly } from 'svelte/transition';

	/**
	 * PickVid, the 2014 PhoneGap app, acted out. The screens, the prompts and the
	 * trailer are the original's; the server full of friends' photos is not there
	 * any more, so the photos taken for its promo video stand in for it. A photo
	 * the visitor picks stays in the page.
	 */
	type Page = 'name' | 'style' | 'prompts' | 'camera' | 'friends' | 'watch';
	const ORDER: Page[] = ['name', 'style', 'prompts', 'camera', 'friends', 'watch'];
	const PROMPTS = [
		'Surroundings',
		'Object Behind You',
		'Sad Face',
		'Selfie',
		'Random Person',
		'Handheld Object',
	];
	const FRIENDS = ['chris', 'sara', 'stephanie'];
	/** One card before each prompt's photos, and a last one before the end of the world. */
	const CARDS = [
		'In a World…',
		'Where Danger is Everywhere',
		'Where There is No Hope',
		'A Group of Heroes',
		'Must Defeat the Enemy',
		'With Their Secret Weapons',
		'To Save the World Before it is Too Late',
	];
	/** The Earth starts to go here, so it is gone on the music's last hit. */
	const EXPLOSION_AT = 54.6;
	const TRAILER_END = 62.8;
	const FADE = 0.32;

	const photoOf = (person: string, prompt: number) =>
		`/pickvid/${person}-${prompt + 1}.avif`;

	let page = $state<Page>('name');
	let direction = $state(1);
	let name = $state('');
	let needs_name = $state(false);
	let prompt = $state(0);
	/** The visitor's photos so far, by prompt. */
	let taken = $state<(string | undefined)[]>(PROMPTS.map(() => undefined));
	/** The one in the viewfinder, not accepted yet. */
	let shot = $state<string>();
	let is_flashing = $state(false);

	let status = $state('');
	let is_checking = $state(false);
	let arrived = $state(0);

	let time = $state(0);
	let is_playing = $state(false);
	let is_muted = $state(false);
	let audio = $state<HTMLAudioElement>();
	let explosion = $state<HTMLVideoElement>();
	const own_urls: string[] = [];
	let timers: ReturnType<typeof setTimeout>[] = [];

	const has_friends = $derived(arrived === FRIENDS.length * PROMPTS.length);
	const is_over = $derived(time >= TRAILER_END);
	const slides = $derived.by(() => {
		const list: { image?: string; text?: string }[] = [{ image: '/pickvid/title.avif' }];
		CARDS.forEach((text, i) => {
			list.push({ text });
			if (i >= PROMPTS.length) return;
			const mine = taken[i];
			if (mine) list.push({ image: mine });
			for (const friend of FRIENDS) list.push({ image: photoOf(friend, i) });
		});
		return list;
	});
	const slide_length = $derived(EXPLOSION_AT / slides.length);
	const slide_index = $derived(
		Math.min(slides.length - 1, Math.floor(time / slide_length)),
	);
	const slide_time = $derived(time - slide_index * slide_length);
	const slide_opacity = $derived(
		Math.max(0, Math.min(1, slide_time / FADE, (slide_length - slide_time) / FADE)),
	);
	const is_exploding = $derived(time >= EXPLOSION_AT);

	function go(to: Page) {
		direction = ORDER.indexOf(to) >= ORDER.indexOf(page) ? 1 : -1;
		if (page === 'watch') stop();
		if (to === 'camera') shot = taken[prompt];
		page = to;
	}

	function begin(event: SubmitEvent) {
		event.preventDefault();
		needs_name = !name.trim();
		if (!needs_name) go('style');
	}

	function snap() {
		is_flashing = true;
		later(() => (is_flashing = false), 260);
		shot = photoOf('brian', prompt);
	}
	function pickOwn(event: Event & { currentTarget: HTMLInputElement }) {
		const file = event.currentTarget.files?.[0];
		if (!file) return;
		shot = URL.createObjectURL(file);
		own_urls.push(shot);
	}
	function accept() {
		taken[prompt] = shot;
		go('prompts');
	}

	function later(run: () => void, ms: number) {
		timers.push(setTimeout(run, ms));
	}
	function getFriends() {
		if (is_checking) return;
		is_checking = true;
		arrived = 0;
		status = 'Checking Server';
		later(() => (status = 'Checking Device'), 1100);
		later(() => (status = 'Downloading Pictures'), 1800);
		const total = FRIENDS.length * PROMPTS.length;
		for (let i = 1; i <= total; i++) later(() => (arrived = i), 1900 + i * 110);
		later(
			() => {
				status = '';
				is_checking = false;
			},
			2000 + total * 110,
		);
	}

	function play() {
		if (is_over) time = 0;
		if (audio) {
			audio.currentTime = time;
			audio.play().catch(() => {});
		}
		is_playing = true;
	}
	function pause() {
		is_playing = false;
		audio?.pause();
		explosion?.pause();
	}
	function stop() {
		pause();
		time = 0;
	}
	function watch() {
		go('watch');
		time = 0;
		play();
	}

	// The music keeps the time; without sound the clock does.
	$effect(() => {
		if (!is_playing) return;
		let last = performance.now();
		let frame = requestAnimationFrame(function step(now) {
			// A frame's timestamp can be a little before `last`, so never go back.
			const passed = Math.max(0, Math.min(0.1, (now - last) / 1000));
			last = now;
			time = audio && !audio.paused ? audio.currentTime : time + passed;
			if (time >= TRAILER_END) return pause();
			frame = requestAnimationFrame(step);
		});
		return () => cancelAnimationFrame(frame);
	});
	$effect(() => {
		if (!explosion || !is_exploding || !is_playing) return;
		// Lined up when it starts or resumes, not on every frame.
		explosion.currentTime = untrack(() => time) - EXPLOSION_AT;
		explosion.play().catch(() => {});
	});

	onMount(() => {
		const onVisibility = () => document.hidden && is_playing && pause();
		document.addEventListener('visibilitychange', onVisibility);
		return () => {
			document.removeEventListener('visibilitychange', onVisibility);
			for (const timer of timers) clearTimeout(timer);
			for (const url of own_urls) URL.revokeObjectURL(url);
		};
	});
</script>

{#snippet bar(back?: Page)}
	<div class="bar">
		{#if back}
			<button class="back" aria-label="Back" onclick={() => go(back)} {@attach ripple()}>
				<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M15 5l-7 7 7 7" /></svg>
			</button>
		{/if}
		<p>Pick Vid</p>
	</div>
{/snippet}

<div class="phone" class:sideways={page === 'watch'}>
	<div class="screen">
		{#key page}
			<div
				class="page"
				in:fly={{ x: `${direction * 100}%`, duration: 300, opacity: 1 }}
				out:fly={{ x: `${direction * -100}%`, duration: 300, opacity: 1 }}>
				{#if page === 'name'}
					{@render bar()}
					<form class="content" onsubmit={begin}>
						<img class="logo" src="/pickvid/logo.avif" alt="" width="600" height="600" />
						<label for="pickvid-name">Enter Your Name:</label>
						<input
							id="pickvid-name"
							type="text"
							autocomplete="off"
							placeholder="First and Last Name"
							bind:value={name}
							oninput={() => (needs_name = false)}
							aria-invalid={needs_name}
							aria-describedby={needs_name ? 'pickvid-needs-name' : undefined} />
						{#if needs_name}
							<p class="error" id="pickvid-needs-name">Please Enter Your Name to Begin</p>
						{/if}
						<button class="big" {@attach ripple()}>Create Video</button>
					</form>
				{:else if page === 'style'}
					{@render bar('name')}
					<div class="content">
						<!-- prettier-ignore -->
						<h2><i>P</i>ick a <i>S</i>tyle</h2>
						<button class="big" onclick={() => go('prompts')} {@attach ripple()}>
							Action
						</button>
						<button class="big" onclick={() => go('prompts')} {@attach ripple()}>
							Romantic Comedy
						</button>
					</div>
				{:else if page === 'prompts'}
					{@render bar('style')}
					<div class="content">
						<!-- prettier-ignore -->
						<h2><i>T</i>ake a <i>P</i>icture of:</h2>
						{#each PROMPTS as text, i (text)}
							<button
								class="big prompt"
								onclick={() => {
									prompt = i;
									go('camera');
								}}
								{@attach ripple()}>
								{text}
								{#if taken[i]}<img src={taken[i]} alt="Taken" />{/if}
							</button>
						{/each}
						<button class="big green" onclick={() => go('friends')} {@attach ripple()}>
							Watch
						</button>
					</div>
				{:else if page === 'camera'}
					{@render bar('prompts')}
					<div class="content">
						<div class="viewfinder" class:flash={is_flashing}>
							{#if shot}
								<img src={shot} alt={PROMPTS[prompt]} />
							{:else}
								<p>{PROMPTS[prompt]}</p>
							{/if}
						</div>
						<button class="big" onclick={snap} {@attach ripple()}>Take Pic</button>
						<label class="big own" {@attach ripple()}>
							Use My Own
							<input type="file" accept="image/*" onchange={pickOwn} />
						</label>
						{#if shot}
							<button class="big green" onclick={accept} {@attach ripple()}>
								Accept
							</button>
						{/if}
					</div>
				{:else if page === 'friends'}
					{@render bar('prompts')}
					<div class="content">
						<div class="status" role="status">
							{#if is_checking}<span class="spinner" aria-hidden="true"></span>{/if}
							{status}
						</div>
						<button
							class="big"
							disabled={is_checking || has_friends}
							onclick={getFriends}
							{@attach ripple({ enabled: !is_checking && !has_friends })}>
							Get Friends Pics
						</button>
						<button
							class="big"
							disabled={!has_friends}
							onclick={watch}
							{@attach ripple({ enabled: has_friends })}>
							Watch
						</button>
						<div class="album" aria-hidden="true">
							{#each PROMPTS as text, i (text)}
								{#each FRIENDS as friend, f (friend)}
									<img
										class:here={arrived > i * FRIENDS.length + f}
										src={photoOf(friend, i)}
										alt="" />
								{/each}
							{/each}
						</div>
					</div>
				{:else}
					<div class="trailer">
						{#if !is_exploding}
							{@const slide = slides[slide_index]}
							{#if slide.image}
								<img
									src={slide.image}
									alt=""
									style:opacity={slide_opacity}
									style:scale={1 + slide_time * 0.03} />
							{:else}
								<p style:opacity={slide_opacity}>{slide.text}</p>
							{/if}
						{/if}
						<video
							bind:this={explosion}
							class:shown={is_exploding}
							muted
							playsinline
							preload="auto"
							aria-hidden="true">
							<source
								src="/pickvid/explosion-av1.mp4"
								type={'video/mp4; codecs="av01.0.05M.08"'} />
							<source src="/pickvid/explosion-h264.mp4" type="video/mp4" />
						</video>
						<button
							class="toggle"
							class:resting={!is_playing}
							aria-label={is_playing ? 'Pause' : is_over ? 'Watch again' : 'Play'}
							onclick={() => (is_playing ? pause() : play())}>
							{#if !is_playing}
								<svg viewBox="0 0 24 24" aria-hidden="true">
									{#if is_over}
										<path class="again" d="M5 12a7 7 0 1 0 2.05-4.95M5 4v4h4" />
									{:else}
										<path d="M8 5v14l11-7z" />
									{/if}
								</svg>
							{/if}
						</button>
						{#if !is_playing}{@render bar('friends')}{/if}
						<button
							class="sound"
							aria-label={is_muted ? 'Unmute' : 'Mute'}
							onclick={() => (is_muted = !is_muted)}
							{@attach ripple()}>
							<svg viewBox="0 0 24 24" aria-hidden="true">
								<path d="M4 9.5h3.5L12 5.5v13l-4.5-4H4z" />
								<path
									class="line"
									d={is_muted
										? 'M15.5 9.5l5 5M20.5 9.5l-5 5'
										: 'M15 9.2a4 4 0 0 1 0 5.6M17.5 6.7a7.5 7.5 0 0 1 0 10.6'} />
							</svg>
						</button>
					</div>
				{/if}
			</div>
		{/key}
	</div>
	<audio bind:this={audio} bind:muted={is_muted} src="/pickvid/action.mp3" preload="auto">
	</audio>
</div>

<style>
	@font-face {
		font-family: 'PickVid Script';
		src: url('/pickvid/pacifico.woff') format('woff');
		font-display: swap;
	}
	@font-face {
		font-family: 'PickVid Lato';
		src: url('/pickvid/lato.woff') format('woff');
		font-display: swap;
	}

	/* The room it is held up in: tall enough for the phone either way round. */
	.phone {
		--bezel: 14px;
		--blue: oklch(0.64 0.2 254);
		--green: oklch(0.6 0.19 143);
		--tall: clamp(650px, calc(100svh - 14.5rem), 690px);
		display: grid;
		width: 372px;
		height: var(--tall);
		max-width: 100%;
		margin-inline: auto;
		padding: 46px var(--bezel);
		border-radius: 46px;
		background: linear-gradient(#26282d, #0d0e11);
		outline: 1px solid rgb(255 255 255 / 0.16);
		transition:
			width 500ms cubic-bezier(0.25, 1, 0.5, 1),
			height 500ms cubic-bezier(0.25, 1, 0.5, 1),
			margin 500ms cubic-bezier(0.25, 1, 0.5, 1),
			padding 500ms cubic-bezier(0.25, 1, 0.5, 1);
		/* Turned on its side for the film, in the middle of the same space. */
		&.sideways {
			width: min(100%, 960px);
			height: 510px;
			margin-block: calc((var(--tall) - 510px) / 2);
			padding: var(--bezel) 46px;
		}
	}
	.screen {
		position: relative;
		overflow: hidden;
		border-radius: 6px;
		background: #ebebeb;
		color: #000;
		font-family: 'PickVid Lato', Lato, sans-serif;
		container-type: size;
	}
	.page {
		position: absolute;
		inset: 0;
		overflow: hidden auto;
		scrollbar-width: none;
		background: #ebebeb;
	}

	button,
	.own {
		border: 0;
		font: inherit;
		cursor: pointer;
		&:focus-visible {
			outline: 3px solid #fff;
			outline-offset: -5px;
		}
		&:disabled {
			cursor: default;
		}
	}
	p,
	h2 {
		margin: 0;
	}

	.bar {
		position: sticky;
		top: 0;
		z-index: 2;
		height: 50px;
		background: linear-gradient(to top, #000, #969696);
		p {
			color: #fff;
			font-family: 'PickVid Script', cursive;
			font-size: 27px;
			line-height: 48px;
			text-align: center;
			text-shadow: -1px -1px 3px rgb(0 0 0 / 0.75);
		}
	}
	.back {
		position: absolute;
		inset: 0 auto 0 0;
		overflow: hidden;
		width: 46px;
		padding: 0;
		background: #777;
		transition: background-color 300ms ease;
		&:hover {
			transition: none;
			background: #8c8c8c;
		}
		&:active {
			background: #555;
		}
		svg {
			display: block;
			width: 30px;
			margin: auto;
			fill: none;
			stroke: #e4e4e4;
			stroke-width: 2.5;
		}
	}

	.content {
		display: grid;
		gap: 14px;
		padding: 18px 5% 28px;
	}
	h2 {
		padding: 14px 0 6px;
		color: #000;
		font-family: 'PickVid Script', cursive;
		font-size: 28px;
		font-weight: 400;
		letter-spacing: normal;
		line-height: 1.3;
		i {
			color: var(--blue);
			font-style: normal;
		}
	}
	.logo {
		width: min(100%, 270px);
		height: auto;
		margin: 6px auto 4px;
	}
	label:not(.own) {
		font-size: 21px;
	}
	input[type='text'] {
		width: 100%;
		height: 46px;
		padding: 0 14px;
		border: 1px solid #bbb;
		border-radius: 6px;
		background: #fff;
		color: #000;
		font: inherit;
		font-size: 18px;
		&:focus-visible {
			outline: none;
			border-color: var(--blue);
			box-shadow: 0 0 6px oklch(from var(--blue) l c h / 0.5);
		}
		&[aria-invalid='true'] {
			border-color: oklch(0.55 0.21 27);
		}
	}
	.error {
		margin-top: -6px;
		color: oklch(0.5 0.21 27);
		font-size: 15px;
	}

	.big {
		--tone: var(--blue);
		position: relative;
		overflow: hidden;
		display: block;
		width: 100%;
		min-height: 46px;
		padding: 8px 16px;
		border-radius: 20px;
		background: linear-gradient(
			to top,
			var(--tone),
			oklch(from var(--tone) calc(l + 0.13) calc(c * 0.6) h)
		);
		color: #fff;
		font-size: 20px;
		line-height: 1.4;
		text-align: center;
		transition:
			filter 300ms ease,
			opacity 300ms ease,
			scale 200ms ease,
			translate 200ms ease;
		&:hover:not(:disabled) {
			transition:
				scale 200ms ease,
				translate 200ms ease;
			filter: brightness(1.12);
		}
		&:active:not(:disabled) {
			scale: 0.97;
			translate: 0 2px;
		}
		&:disabled {
			opacity: 0.45;
		}
		&.green {
			--tone: var(--green);
		}
	}
	.prompt img {
		position: absolute;
		inset: 0 0 0 auto;
		width: 58px;
		height: 100%;
		object-fit: cover;
	}
	.content > .prompt + .green {
		margin-top: 14px;
	}
	.own input {
		position: absolute;
		inset: 0;
		opacity: 0;
		cursor: pointer;
		font-size: 0;
	}
	.own:has(input:focus-visible) {
		outline: 3px solid #fff;
		outline-offset: -5px;
	}

	.viewfinder {
		position: relative;
		display: grid;
		place-items: center;
		aspect-ratio: 4 / 3;
		margin-top: 12px;
		background: #000;
		color: rgb(255 255 255 / 0.7);
		font-size: 20px;
		img {
			position: absolute;
			inset: 0;
			width: 100%;
			height: 100%;
			object-fit: contain;
		}
		&::after {
			content: '';
			position: absolute;
			inset: 0;
			background: #fff;
			opacity: 0;
			transition: opacity 400ms ease;
		}
		&.flash::after {
			transition: none;
			opacity: 1;
		}
	}

	.status {
		display: grid;
		justify-items: center;
		align-content: end;
		gap: 10px;
		height: 96px;
		font-size: 16px;
	}
	.spinner {
		width: 32px;
		height: 32px;
		border: 3px dotted #333;
		border-radius: 50%;
		animation: turn 1.4s linear infinite;
	}
	@keyframes turn {
		to {
			rotate: 1turn;
		}
	}
	.album {
		display: grid;
		grid-template-columns: repeat(6, 1fr);
		gap: 4px;
		margin-top: 12px;
		img {
			width: 100%;
			aspect-ratio: 1;
			object-fit: cover;
			opacity: 0;
			scale: 0.6;
			&.here {
				opacity: 1;
				scale: 1;
				transition:
					opacity 200ms ease,
					scale 300ms cubic-bezier(0.34, 1.56, 0.64, 1);
			}
		}
	}

	/* --- The trailer --- */
	.trailer {
		position: absolute;
		inset: 0;
		overflow: hidden;
		background: #000;
		> img,
		> video {
			position: absolute;
			inset: 0;
			width: 100%;
			height: 100%;
			object-fit: cover;
		}
		> video {
			opacity: 0;
			&.shown {
				opacity: 1;
			}
		}
		> p {
			position: absolute;
			inset: 0;
			display: grid;
			place-items: center;
			padding: 0 7.5%;
			color: #fff;
			font-family: Tahoma, Verdana, 'DejaVu Sans', sans-serif;
			font-size: clamp(22px, 5cqw, 42px);
			font-style: italic;
			font-variant: small-caps;
			font-weight: 700;
			text-align: center;
			text-wrap: balance;
		}
		.bar {
			position: absolute;
			inset: 0 0 auto;
		}
	}
	.toggle {
		position: absolute;
		inset: 0;
		display: grid;
		place-items: center;
		width: 100%;
		background: none;
		&.resting {
			background: rgb(0 0 0 / 0.35);
		}
		svg {
			width: 92px;
			padding: 16px;
			border-radius: 50%;
			background: rgb(0 0 0 / 0.55);
			fill: #fff;
			transition:
				background-color 300ms ease,
				scale 200ms ease;
		}
		.again {
			fill: none;
			stroke: #fff;
			stroke-width: 2;
			stroke-linecap: round;
			stroke-linejoin: round;
		}
		&:hover svg {
			transition: scale 200ms ease;
			background: var(--blue);
			scale: 1.05;
		}
		&:active svg {
			scale: 0.95;
		}
	}
	.sound {
		position: absolute;
		right: 10px;
		bottom: 10px;
		overflow: hidden;
		width: 40px;
		height: 40px;
		padding: 8px;
		border-radius: 50%;
		background: rgb(0 0 0 / 0.5);
		transition: background-color 300ms ease;
		&:hover {
			transition: none;
			background: rgb(0 0 0 / 0.8);
		}
		&:active {
			scale: 0.94;
		}
		svg {
			display: block;
			fill: #fff;
		}
		.line {
			fill: none;
			stroke: #fff;
			stroke-width: 2;
			stroke-linecap: round;
		}
	}

	@media (max-width: 860px) {
		.phone {
			--bezel: 12px;
			--tall: 640px;
			padding-block: 26px;
			border-radius: 34px;
		}
		.phone.sideways {
			height: auto;
			aspect-ratio: 16 / 10;
			margin-block: 0;
			padding: 10px;
			border-radius: 22px;
		}
	}
	@media (prefers-reduced-motion: reduce) {
		.phone {
			transition: none;
		}
	}
</style>
