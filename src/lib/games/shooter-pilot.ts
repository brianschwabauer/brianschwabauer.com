/**
 * Calamity Shooter Pilot (shooterpilot.swf, Flash CS4 / ActionScript 3,
 * 720×480 at 30 fps).
 *
 * The whole game, from its ActionScript: a 1920×1080 fly-through of the
 * Calamity city loops behind a cockpit overlay, and every arrow-key KEY_DOWN
 * nudges the video 15 px (right moves it left, up moves it up), so holding a
 * key steers at the keyboard's repeat rate. Nothing to shoot, no score.
 *
 * Differences: the video here is the 1200×800 middle of the original frame,
 * which leaves ±240 px of steering sideways and ±160 px up and down (the
 * original let you push the video off the stage into black). The keyboard
 * repeat is emulated: one nudge on press, then one every frame after 8 frames.
 */
import { loadImage, type Game, type Input } from './engine.ts';

const W = 720;
const H = 480;
const VIDEO_W = 1200;
const VIDEO_H = 800;
/** The stage opens on the same part of the frame the original did. */
const START_X = -240;
const START_Y = -160;
const NUDGE = 15;
const REPEAT_DELAY = 8;

export default function createGame(): Game {
	let cockpit: HTMLImageElement | null = null;
	let video: HTMLVideoElement | null = null;
	let offset_x = START_X;
	let offset_y = START_Y;
	let running = false;

	const clamp = (v: number, min: number, max: number) => Math.min(max, Math.max(min, v));

	function loadVideo(): Promise<HTMLVideoElement> {
		const el = document.createElement('video');
		el.muted = true;
		el.loop = true;
		el.playsInline = true;
		el.preload = 'auto';
		el.disablePictureInPicture = true;
		const av1 = el.canPlayType('video/mp4; codecs="av01.0.05M.08"');
		el.src = av1
			? '/games/shooter-pilot/flight-av1.mp4'
			: '/games/shooter-pilot/flight-h264.mp4';
		return new Promise((resolve, reject) => {
			if (el.readyState >= 2) return resolve(el);
			el.addEventListener('loadeddata', () => resolve(el), { once: true });
			el.addEventListener('error', () => reject(el.error), { once: true });
			// Some phones won't buffer a video before a tap. The poster then shows
			// the cockpit alone, and the flight starts with play().
			setTimeout(() => resolve(el), 4000);
		});
	}

	function step(input: Input) {
		if (input.repeat('right', REPEAT_DELAY, 1)) offset_x -= NUDGE;
		if (input.repeat('left', REPEAT_DELAY, 1)) offset_x += NUDGE;
		if (input.repeat('up', REPEAT_DELAY, 1)) offset_y -= NUDGE;
		if (input.repeat('down', REPEAT_DELAY, 1)) offset_y += NUDGE;
		offset_x = clamp(offset_x, W - VIDEO_W, 0);
		offset_y = clamp(offset_y, H - VIDEO_H, 0);
	}

	function draw(ctx: CanvasRenderingContext2D) {
		ctx.fillStyle = '#000';
		ctx.fillRect(0, 0, W, H);
		if (video && video.readyState >= 2)
			ctx.drawImage(video, offset_x, offset_y, VIDEO_W, VIDEO_H);
		if (cockpit) ctx.drawImage(cockpit, 0, 0, W, H);
	}

	return {
		width: W,
		height: H,
		fps: 30,
		async load() {
			[cockpit, video] = await Promise.all([
				loadImage('/games/shooter-pilot/cockpit.avif'),
				loadVideo(),
			]);
		},
		reset() {
			offset_x = START_X;
			offset_y = START_Y;
			if (video) video.currentTime = 0;
		},
		step,
		draw,
		setRunning(next) {
			running = next;
			if (!video) return;
			if (running) video.play().catch(() => {});
			else video.pause();
		},
		destroy() {
			if (video) {
				video.pause();
				video.removeAttribute('src');
				video.load();
			}
			video = null;
			cockpit = null;
		},
	};
}
