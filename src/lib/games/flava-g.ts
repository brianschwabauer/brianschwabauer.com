/**
 * Flava G (2010), ported from the original ActionScript. A stage for a rapper
 * friend: number keys pick his dance moves while he raps, his music video, his
 * four songs, and his life story.
 */
import { AlphaVideo } from './alpha-video.ts';
import { GameAudio } from './audio.ts';
import type { Game, Input, NumberKey, StagePointer } from './engine.ts';
import { Buttons, loadMovie, type Clip, type Movie } from './swf.ts';

const BASE = '/games/flava-g';
const CDN = 'https://cdn.brianschwabauer.com/media/games/flava-g';
const WIDTH = 720;
const HEIGHT = 480;
const FPS = 30;

/** The main timeline's frames. */
const FRAME = { menu: 1, dance: 2, video: 3, raps: 4, info: 5 };
/** Where the curtain starts to close on a page, and the last frame before the menu. */
const CLOSING: Record<number, [from: number, to: number]> = {
	[FRAME.info]: [10, 75],
	[FRAME.raps]: [80, 145],
	[FRAME.dance]: [151, 216],
};

/** Video characters in the movie, by the file each became. */
const STAGE = { 7: 'stage', 24: 'stage-open' };
const OPENING = 49;
const CLOSING_CURTAIN = 95;
/** The moves on keys 2 to 9. Key 1 is the whole song. */
const MOVES: Record<number, string> = {
	27: 'cardriver',
	29: 'flavagdance',
	31: 'handstand',
	33: 'irish',
	35: 'jerk',
	37: 'stankyleg',
	39: 'thriller',
	41: 'weird',
};
const MOVE_IDS = Object.keys(MOVES).map(Number);
/** Stand-ins for the two Flash video players, which streamed files of their own. */
const WHOLE_SONG = 1000;
const MUSIC_VIDEO = 1001;
const PLAYER_SPRITE = 6;

/** Buttons on the raps page, with the frame each shows. */
const SONGS: Record<string, number> = {
	chosenone: 2,
	dodaflavag: 3,
	tupelo: 4,
	tributetothepeople: 5,
};
const SONGS_STOPPED = 6;

/** The music video's controls: a bar along the bottom that hides itself. */
const BAR = { x: 12, y: 436, w: WIDTH - 24, h: 32 };
const TRACK = { x: BAR.x + 44, w: BAR.w - 60 };
const BAR_SHOWS = 2.5 * FPS;

class FlavaG implements Game {
	readonly width = WIDTH;
	readonly height = HEIGHT;
	readonly fps = FPS;

	#movie: Movie | null = null;
	#root: Clip | null = null;
	#audio = new GameAudio(BASE);
	#buttons = new Buttons();
	#muted = false;
	#running = false;
	/** The page showing, or the one the curtain is closing on. */
	#page = FRAME.menu;
	/** Steps since the curtain started to close, or null. */
	#closing: number | null = null;
	#opening = 0;
	#bar = 0;
	#scrubbing = false;

	get muted() {
		return this.#muted;
	}
	set muted(muted: boolean) {
		this.#muted = muted;
		this.#audio.muted = muted;
		for (const id of [WHOLE_SONG, MUSIC_VIDEO]) {
			const video = this.#movie?.videos.get(id);
			if (video) video.element.muted = muted;
		}
	}

	async load() {
		const movie = (this.#movie = await loadMovie(BASE));
		const { chars, root } = movie.data;
		const player = { t: 'video', n: 1, w: 320, h: 240 } as const;
		chars[WHOLE_SONG] = player;
		chars[MUSIC_VIDEO] = player;
		const song = chars[26];
		if (song.t === 'sprite')
			for (const op of song.f[0]) if (op.c === PLAYER_SPRITE) op.c = WHOLE_SONG;
		for (const op of root?.f[FRAME.video - 1] ?? [])
			if (op.c === PLAYER_SPRITE) op.c = MUSIC_VIDEO;

		const stop = (clip: Clip) => clip.stop();
		for (const id of [43, 93, 50]) movie.scripts.set(id, { 1: stop });
		movie.scripts.set(23, { 10: stop, 20: stop });

		const av1 =
			document.createElement('video').canPlayType('video/mp4; codecs="av01.0.05M.08"') ===
			'probably';
		const file = (base: string, name: string) =>
			`${base}/${name}-${av1 ? 'av1' : 'h264'}.mp4`;
		for (const [id, name] of Object.entries(STAGE))
			movie.videos.set(Number(id), new AlphaVideo(file(BASE, name), { loop: true }));
		for (const [id, name] of Object.entries(MOVES))
			movie.videos.set(
				Number(id),
				new AlphaVideo(file(BASE, name), {
					alpha: true,
					loop: true,
					preload: 'metadata',
				}),
			);
		movie.videos.set(OPENING, new AlphaVideo(file(BASE, 'opening'), { alpha: true }));
		movie.videos.set(
			CLOSING_CURTAIN,
			new AlphaVideo(file(BASE, 'closing'), { alpha: true }),
		);
		const streamed = { sound: true, preload: 'none', cross_origin: true } as const;
		movie.videos.set(
			WHOLE_SONG,
			new AlphaVideo(file(CDN, 'wholesong'), { ...streamed, alpha: true }),
		);
		movie.videos.set(MUSIC_VIDEO, new AlphaVideo(file(CDN, 'dodaflavag'), streamed));

		this.#root = movie.createRoot();
		this.#root.stop();
		await Promise.all([7, 24, OPENING].map((id) => this.#video(id)?.ready()));
	}

	#video(id: number) {
		return this.#movie?.videos.get(id);
	}

	reset() {
		this.#show(FRAME.menu);
	}

	#show(page: number) {
		const root = this.#root;
		if (!root) return;
		this.#page = page;
		this.#closing = null;
		this.#buttons.reset();
		this.#silence();
		for (const id of [OPENING, CLOSING_CURTAIN, ...MOVE_IDS]) this.#video(id)?.pause();
		root.gotoAndStop(page);
		this.#video(page === FRAME.menu ? 7 : 24)?.play();
		this.#video(page === FRAME.menu ? 24 : 7)?.pause();
		if (CLOSING[page]) {
			this.#opening = 0;
			this.#video(OPENING)?.play(0);
		}
		if (page === FRAME.dance) {
			this.#dance(1);
			this.#video(WHOLE_SONG)?.play(0);
		}
		if (page === FRAME.video) {
			this.#bar = BAR_SHOWS;
			this.#video(MUSIC_VIDEO)?.play(0);
		}
	}

	#silence() {
		this.#audio.song(null);
		this.#video(WHOLE_SONG)?.pause();
		this.#video(MUSIC_VIDEO)?.pause();
	}

	/** Back to the menu, behind a closing curtain. */
	#leave() {
		const closing = CLOSING[this.#page];
		if (!closing || !this.#root) return this.#show(FRAME.menu);
		this.#silence();
		this.#buttons.reset();
		this.#closing = 0;
		for (const id of MOVE_IDS) this.#video(id)?.pause();
		this.#video(CLOSING_CURTAIN)?.play(0);
		this.#root.gotoAndPlay(closing[0]);
	}

	/** Dance move 1 to 9. The song goes on through all of them. */
	#dance(move: number) {
		const moves = this.#root?.find('game_mc.freestylemoves');
		if (!moves) return;
		moves.gotoAndStop(move);
		moves.get('wholesong.wholesong').alpha = move === 1 ? 1 : 0;
		for (const [i, id] of MOVE_IDS.entries()) {
			if (i === move - 2) this.#video(id)?.play(0);
			else this.#video(id)?.pause();
		}
	}

	step(input: Input) {
		const root = this.#root;
		if (!root) return;
		if (this.#closing !== null) {
			this.#closing++;
			const [, last] = CLOSING[this.#page];
			// Holds at the end for a curtain that got off to a late start.
			if (root.currentFrame < last) root.advance();
			else if (this.#video(CLOSING_CURTAIN)?.ended || this.#closing > 4 * FPS)
				this.#show(FRAME.menu);
			return;
		}
		root.advance();
		for (const curtain of root.children)
			if (curtain.node.id === 50)
				curtain.node.visible = !this.#video(OPENING)?.ended && ++this.#opening < 4 * FPS;
		if (this.#page === FRAME.dance) {
			for (let move = 1; move <= 9; move++)
				if (input.pressed(`key${move}` as NumberKey)) this.#dance(move);
		}
		if (this.#page === FRAME.video) {
			const video = this.#video(MUSIC_VIDEO);
			if (input.pressed('confirm')) this.#toggleVideo();
			if (!this.#scrubbing && video?.playing && !video.ended && this.#bar > 0)
				this.#bar--;
			if (video?.ended) this.#bar = BAR_SHOWS;
		}
	}

	draw(ctx: CanvasRenderingContext2D) {
		ctx.fillStyle = '#000';
		ctx.fillRect(0, 0, WIDTH, HEIGHT);
		this.#root?.draw(ctx);
		if (this.#page === FRAME.video && this.#bar > 0) this.#drawBar(ctx);
	}

	#drawBar(ctx: CanvasRenderingContext2D) {
		const video = this.#video(MUSIC_VIDEO);
		if (!video) return;
		const { currentTime, duration } = video.element;
		const middle = BAR.y + BAR.h / 2;
		ctx.save();
		ctx.globalAlpha = Math.min(1, this.#bar / 8);
		ctx.fillStyle = 'rgb(51 51 51 / 0.7)';
		ctx.beginPath();
		ctx.roundRect(BAR.x, BAR.y, BAR.w, BAR.h, 6);
		ctx.fill();
		ctx.fillStyle = '#fff';
		ctx.beginPath();
		const left = BAR.x + 14;
		if (video.playing && !video.ended) {
			ctx.rect(left, middle - 7, 4.5, 14);
			ctx.rect(left + 8.5, middle - 7, 4.5, 14);
		} else {
			ctx.moveTo(left, middle - 8);
			ctx.lineTo(left + 14, middle);
			ctx.lineTo(left, middle + 8);
		}
		ctx.fill();
		const part = duration ? currentTime / duration : 0;
		ctx.fillStyle = 'rgb(255 255 255 / 0.3)';
		ctx.fillRect(TRACK.x, middle - 2, TRACK.w, 4);
		ctx.fillStyle = '#e01020';
		ctx.fillRect(TRACK.x, middle - 2, TRACK.w * part, 4);
		ctx.beginPath();
		ctx.arc(TRACK.x + TRACK.w * part, middle, 6, 0, 2 * Math.PI);
		ctx.fillStyle = '#fff';
		ctx.fill();
		ctx.restore();
	}

	#toggleVideo() {
		const video = this.#video(MUSIC_VIDEO);
		if (!video) return;
		if (video.ended) video.play(0);
		else if (video.playing) video.pause();
		else video.play();
		this.#bar = BAR_SHOWS;
	}

	#onTrack(x: number, y: number) {
		return this.#bar > 0 && y >= BAR.y && y <= BAR.y + BAR.h && x >= TRACK.x - 12;
	}

	#scrub(x: number) {
		const el = this.#video(MUSIC_VIDEO)?.element;
		if (!el?.duration) return;
		const part = Math.max(0, Math.min(1, (x - TRACK.x) / TRACK.w));
		el.currentTime = part * (el.duration - 0.1);
	}

	pointer(event: StagePointer) {
		const root = this.#root;
		if (!root || this.#closing !== null) return;
		const clicked = this.#buttons.handle(root, event)?.name;
		if (this.#page === FRAME.video && !clicked && !this.#buttons.over) {
			const shown = this.#bar > 0;
			if (event.type === 'down' && this.#onTrack(event.x, event.y))
				this.#scrubbing = true;
			if (this.#scrubbing) {
				if (event.type !== 'leave') this.#scrub(event.x);
				if (event.type === 'up' || event.type === 'leave') this.#scrubbing = false;
				this.#bar = BAR_SHOWS;
				return;
			}
			if (event.type !== 'leave') this.#bar = BAR_SHOWS;
			if (event.type === 'up' && shown) this.#toggleVideo();
			return;
		}
		switch (clicked) {
			case undefined:
				return;
			case 'game':
				return this.#show(FRAME.dance);
			case 'video_mc':
				return this.#show(FRAME.video);
			case 'raps':
				return this.#show(FRAME.raps);
			case 'info_btn':
				return this.#show(FRAME.info);
			case 'stop_btn':
				this.#audio.song(null);
				root.get('music_mc').gotoAndStop(SONGS_STOPPED);
				return this.#buttons.reset();
			case 'menu_btn':
			case 'menu2_btn':
			case 'menu3_btn':
			case 'menu5_btn':
			case 'menu6_btn':
				return this.#leave();
			default:
				if (!SONGS[clicked]) return;
				this.#audio.song(clicked, { restart: true, loop: false });
				root.get('music_mc').gotoAndStop(SONGS[clicked]);
		}
	}

	cursor() {
		if (this.#buttons.over) return 'pointer';
		return this.#page === FRAME.video && this.#closing === null ? 'pointer' : 'default';
	}

	setRunning(running: boolean) {
		if (running && !this.#running)
			this.#video(this.#page === FRAME.menu ? 7 : 24)?.play();
		this.#running = running;
		this.#audio.setRunning(running);
		for (const video of this.#movie?.videos.values() ?? []) video.hold(!running);
	}

	destroy() {
		this.#audio.destroy();
		this.#movie?.destroy();
		this.#movie = null;
		this.#root = null;
	}
}

export default () => new FlavaG();
