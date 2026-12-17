// Generates a '-thumb.avif' sibling for every starfield tile
// (src/lib/components/about/starfield-images.ts) that doesn't have one, and
// regenerates the manifest the pool reads: starfield-images.ts is the full
// 503-name pool, and any tile can land in the initial seeded field — so a
// tile without a thumb ships its full-size original (some are 2048px / 170KB+
// for a slot that renders at ~150px) on a cold page load.
//
// Thumbs the media-thumbs.mjs pipeline already made (1024px, for gallery
// srcsets) are kept as-is — the starfield happily uses them, and the naming
// is identical. Existing thumbs are never re-encoded, so an uploaded key never
// changes bytes. A tile gets a thumb when its original is ≥ 800px on its
// longest side OR heavier than 100KB: the small-but-heavy ones are mostly
// animated clips (480px, up to 1.2MB), where pixel size says nothing about
// bytes. Below both, a variant would barely save anything.
//
// Stills → 640px single-frame AVIF. Animated AVIFs stay ANIMATED (the hero's
// canvas plays them through WebCodecs, the DOM field as <img>) → 360px AV1
// image sequence at the original frame rate; a tile is ≤ ~250px wide, and
// the animation's noisy footage is where the bytes go, so fewer pixels at a
// moderate CRF is the saving. A thumb that doesn't come out at least 20%
// smaller than its original is discarded.
//
// Needs ffmpeg/ffprobe (with libsvtav1) and avifenc — ImageMagick builds
// without libheif can't read or write AVIF.
//
//   node scripts/starfield-thumbs.mjs
import {
	readFileSync,
	writeFileSync,
	existsSync,
	statSync,
	unlinkSync,
	openSync,
	readSync,
	closeSync,
} from 'node:fs';
import { execFile, spawn } from 'node:child_process';
import { join, dirname } from 'node:path';
import { fileURLToPath } from 'node:url';
import { promisify } from 'node:util';
import { cpus } from 'node:os';

const run = promisify(execFile);
const root = join(dirname(fileURLToPath(import.meta.url)), '..');
const media_dir = join(root, 'media');
const pool_path = join(root, 'src/lib/components/about/starfield-images.ts');
const out_path = join(root, 'src/lib/components/about/starfield-thumbs.ts');

const MIN_SIDE = 800;
const MIN_BYTES = 100 * 1024;
const THUMB_SIDE = 640;
const ANIM_THUMB_SIDE = 360;
const MAX_RATIO = 0.8;

const pool = [
	...readFileSync(pool_path, 'utf8').matchAll(/'([^']+\.(?:avif|png|jpe?g))'/g),
]
	.map((m) => m[1])
	.filter((n) => !n.endsWith('-thumb.avif'));

const thumbName = (name) => name.replace(/\.[a-z0-9]+$/i, '-thumb.avif');

/** longest-side cap as an ffmpeg scale filter — never upscales, keeps even dims */
const scaleTo = (side) =>
	`scale=w='if(gte(iw,ih),trunc(min(${side},iw)/2)*2,-2)':h='if(gte(iw,ih),-2,trunc(min(${side},ih)/2)*2)':flags=lanczos`;

/** [width, height, index of the LAST video stream] — animated AVIFs carry a
 *  one-frame cover stream first, then the animation track */
async function probe(path) {
	const { stdout } = await run('ffprobe', [
		'-v',
		'error',
		'-select_streams',
		'v',
		'-show_entries',
		'stream=width,height',
		'-of',
		'csv=p=0',
		path,
	]);
	const streams = stdout.trim().split('\n').filter(Boolean);
	const [w, h] = streams[0].split(',').map(Number);
	return [w, h, streams.length - 1];
}

/** `avis` in the ftyp box marks an AVIF image sequence (same test as
 *  scripts/animated-avifs.mjs) */
function isAnimated(path) {
	if (!path.endsWith('.avif')) return false;
	const buf = Buffer.alloc(64);
	const fd = openSync(path, 'r');
	const n = readSync(fd, buf, 0, 64, 0);
	closeSync(fd);
	return buf.subarray(0, n).includes('avis');
}

async function animatedThumb(src, out, stream) {
	await run('ffmpeg', [
		'-hide_banner',
		'-loglevel',
		'error',
		'-y',
		'-i',
		src,
		'-map',
		`0:v:${stream}`,
		'-vf',
		scaleTo(ANIM_THUMB_SIDE),
		'-pix_fmt',
		'yuv420p',
		'-c:v',
		'libsvtav1',
		'-svtav1-params',
		'svt-log-level=0',
		'-preset',
		'5',
		'-crf',
		'40',
		'-f',
		'avif',
		out,
	]);
}

/** frame 0 → y4m → avifenc (a one-frame y4m encodes as a still image) */
function stillThumb(src, out) {
	return new Promise((resolve, reject) => {
		const dec = spawn('ffmpeg', [
			'-hide_banner',
			'-loglevel',
			'error',
			'-i',
			src,
			'-map',
			'0:v:0',
			'-frames:v',
			'1',
			'-vf',
			scaleTo(THUMB_SIDE),
			'-pix_fmt',
			'yuv420p',
			'-f',
			'yuv4mpegpipe',
			'-',
		]);
		const enc = spawn('avifenc', ['--stdin', '-q', '50', '-s', '6', '-y', '420', out], {
			stdio: ['pipe', 'ignore', 'pipe'],
		});
		dec.stdout.pipe(enc.stdin);
		let err = '';
		dec.stderr.on('data', (d) => (err += d));
		enc.stderr.on('data', (d) => (err += d));
		dec.on('error', reject);
		enc.on('error', reject);
		enc.on('close', (code) => (code === 0 ? resolve() : reject(new Error(err.trim()))));
	});
}

let made = 0;
let kept = 0;
let skipped_small = 0;
let no_gain = 0;
let missing = 0;

async function process(name) {
	const src = join(media_dir, name);
	if (!existsSync(src)) {
		missing++;
		console.error(`MISSING ${name}`);
		return;
	}
	const out = join(media_dir, thumbName(name));
	if (existsSync(out)) {
		kept++;
		return;
	}
	const [w, h, last_stream] = await probe(src);
	const bytes = statSync(src).size;
	if (Math.max(w, h) < MIN_SIDE && bytes <= MIN_BYTES) {
		skipped_small++;
		return;
	}
	if (isAnimated(src)) await animatedThumb(src, out, last_stream);
	else await stillThumb(src, out);
	if (statSync(out).size > bytes * MAX_RATIO) {
		unlinkSync(out);
		no_gain++;
		return;
	}
	made++;
}

const queue = [...pool];
await Promise.all(
	Array.from({ length: Math.max(2, Math.floor(cpus().length / 2)) }, async () => {
		let name;
		while ((name = queue.shift())) {
			try {
				await process(name);
			} catch (err) {
				console.error(`FAILED ${name}: ${err.message}`);
			}
		}
	}),
);

const withThumb = pool.filter((n) => existsSync(join(media_dir, thumbName(n)))).sort();
const body = `// GENERATED by scripts/starfield-thumbs.mjs — do not edit by hand.
// Starfield pool tiles that have a '-thumb.avif' sibling (longest side ${THUMB_SIDE},
// ${ANIM_THUMB_SIDE} for animated clips, or 1024 where scripts/media-thumbs.mjs made
// one first; thumb name = original with its extension replaced by '-thumb.avif').
// Thumbs must be synced to R2 — ./scripts/upload-media-variants.sh does it.
export const STARFIELD_THUMBS: ReadonlySet<string> = new Set([
${withThumb.map((n) => `\t'${n}',`).join('\n')}
]);
`;
writeFileSync(out_path, body);
console.log(
	`pool ${pool.length}: made ${made}, kept ${kept}, small ${skipped_small}, no gain ${no_gain}, missing ${missing} → manifest ${withThumb.length}`,
);
