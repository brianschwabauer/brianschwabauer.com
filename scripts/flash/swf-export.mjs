/**
 * Turns one of the old Flash movies (.swf) into the JSON that
 * src/lib/games/swf.ts draws: every shape as SVG paths, every timeline as a
 * list of display-list changes per frame.
 *
 *   node scripts/flash/swf-export.mjs <movie.swf> <out.json> \
 *        [--root] [--keep Name,Name] [--images dir] [--fonts id,id]
 *
 * --root keeps the main timeline (as symbol 0). --keep limits the exported
 * classes (a character id works too), and everything they don't use is dropped. Coordinates stay in twips
 * (1/20 px), the unit the file uses, so they stay whole numbers.
 *
 * --fonts keeps every glyph of those fonts, for text the code writes. --images
 * is FFDec's image folder, read only for the bitmaps' original sizes.
 *
 * Bitmaps, sounds and video streams are only named here, by character id;
 * their files come from FFDec (`ffdec -export image,sound,movie`), whose file
 * names are the same ids.
 */
import { execFileSync } from 'node:child_process';
import { readdirSync, readFileSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { inflateSync } from 'node:zlib';

const args = process.argv.slice(2);
const flag = (name) => {
	const i = args.indexOf(name);
	return i === -1 ? undefined : (args[i + 1] ?? true);
};
const [in_path, out_path] = args;
const with_root = args.includes('--root');
const keep = typeof flag('--keep') === 'string' ? flag('--keep').split(',') : null;

let raw = readFileSync(in_path);
const signature = raw.toString('latin1', 0, 3);
if (signature === 'CWS')
	raw = Buffer.concat([raw.subarray(0, 8), inflateSync(raw.subarray(8))]);
else if (signature !== 'FWS') throw new Error(`Not a readable SWF: ${signature}`);

/** Byte reader with the format's bit-packed fields. */
class Reader {
	constructor(buffer, pos = 0) {
		this.b = buffer;
		this.pos = pos;
		this.bit = 0;
	}
	align() {
		if (this.bit) {
			this.bit = 0;
			this.pos++;
		}
	}
	ub(n) {
		let v = 0;
		for (let i = 0; i < n; i++) {
			v = v * 2 + ((this.b[this.pos] >> (7 - this.bit)) & 1);
			if (++this.bit === 8) {
				this.bit = 0;
				this.pos++;
			}
		}
		return v;
	}
	sb(n) {
		if (!n) return 0;
		const v = this.ub(n);
		return v >= 2 ** (n - 1) ? v - 2 ** n : v;
	}
	fb(n) {
		return this.sb(n) / 65536;
	}
	u8() {
		this.align();
		return this.b[this.pos++];
	}
	u16() {
		this.align();
		const v = this.b.readUInt16LE(this.pos);
		this.pos += 2;
		return v;
	}
	s16() {
		this.align();
		const v = this.b.readInt16LE(this.pos);
		this.pos += 2;
		return v;
	}
	u32() {
		this.align();
		const v = this.b.readUInt32LE(this.pos);
		this.pos += 4;
		return v;
	}
	fixed() {
		this.align();
		const v = this.b.readInt32LE(this.pos) / 65536;
		this.pos += 4;
		return v;
	}
	fixed8() {
		return this.s16() / 256;
	}
	/** Variable-length u32 (scene and frame-label data). */
	eu32() {
		let v = 0;
		for (let i = 0; i < 5; i++) {
			const byte = this.u8();
			v += (byte & 0x7f) * 2 ** (7 * i);
			if (!(byte & 0x80)) break;
		}
		return v;
	}
	str() {
		this.align();
		const end = this.b.indexOf(0, this.pos);
		const v = this.b.toString('utf8', this.pos, end);
		this.pos = end + 1;
		return v;
	}
	rect() {
		this.align();
		const n = this.ub(5);
		const [x0, x1, y0, y1] = [this.sb(n), this.sb(n), this.sb(n), this.sb(n)];
		this.align();
		return [x0, y0, x1, y1];
	}
	matrix() {
		this.align();
		let [a, b, c, d] = [1, 0, 0, 1];
		if (this.ub(1)) {
			const n = this.ub(5);
			a = this.fb(n);
			d = this.fb(n);
		}
		if (this.ub(1)) {
			const n = this.ub(5);
			b = this.fb(n);
			c = this.fb(n);
		}
		const n = this.ub(5);
		const [tx, ty] = [this.sb(n), this.sb(n)];
		this.align();
		return [round(a), round(b), round(c), round(d), tx, ty];
	}
	/** Color transform: [r, g, b, a] multipliers and offsets, or null when it does nothing. */
	cxform(alpha) {
		this.align();
		const has_add = this.ub(1);
		const has_mult = this.ub(1);
		const n = this.ub(4);
		const count = alpha ? 4 : 3;
		const mult = [1, 1, 1, 1];
		const add = [0, 0, 0, 0];
		if (has_mult) for (let i = 0; i < count; i++) mult[i] = round(this.sb(n) / 256);
		if (has_add) for (let i = 0; i < count; i++) add[i] = this.sb(n);
		this.align();
		if (mult.every((v) => v === 1) && add.every((v) => v === 0)) return null;
		return add.some((v) => v) ? [...mult, ...add] : mult;
	}
	rgb() {
		return hex(this.u8(), this.u8(), this.u8(), 255);
	}
	rgba() {
		return hex(this.u8(), this.u8(), this.u8(), this.u8());
	}
}

function round(v) {
	return Math.round(v * 1e5) / 1e5;
}
function hex(r, g, b, a) {
	const h = [r, g, b, ...(a === 255 ? [] : [a])];
	return `#${h.map((v) => v.toString(16).padStart(2, '0')).join('')}`;
}

/** id → { t: type, ... }, the shape swf.ts reads. */
const chars = new Map();
const fonts = new Map();
const classes = {};

function gradient(r, version, focal) {
	const flags = r.u8();
	const count = flags & 15;
	const stops = [];
	for (let i = 0; i < count; i++) {
		const ratio = r.u8();
		stops.push([round(ratio / 255), version >= 3 ? r.rgba() : r.rgb()]);
	}
	return { stops, spread: flags >> 6, focal: focal ? r.fixed8() : 0 };
}

function fillStyle(r, version) {
	const type = r.u8();
	if (type === 0) return { c: version >= 3 ? r.rgba() : r.rgb() };
	if (type === 0x10 || type === 0x12 || type === 0x13) {
		const m = r.matrix();
		const g = gradient(r, version, type === 0x13);
		return {
			g: type === 0x10 ? 'l' : 'r',
			m,
			s: g.stops,
			...(g.focal ? { f: g.focal } : {}),
		};
	}
	// 0x40/0x41 repeat/clip, 0x42/0x43 the same without smoothing.
	const b = r.u16();
	const m = r.matrix();
	return { b, m, ...(type === 0x40 || type === 0x42 ? { rep: 1 } : {}) };
}

function fillStyles(r, version) {
	let count = r.u8();
	if (count === 255 && version >= 2) count = r.u16();
	return Array.from({ length: count }, () => fillStyle(r, version));
}

function lineStyles(r, version) {
	let count = r.u8();
	if (count === 255) count = r.u16();
	return Array.from({ length: count }, () => {
		const w = r.u16();
		if (version < 4) return { w, c: version >= 3 ? r.rgba() : r.rgb() };
		const start_cap = r.ub(2);
		const join = r.ub(2);
		const has_fill = r.ub(1);
		r.ub(3 + 5 + 1);
		r.ub(2);
		r.align();
		const miter = join === 2 ? r.fixed8() : 0;
		const extra = {
			...(start_cap ? { cap: start_cap } : {}),
			...(join ? { join, miter } : {}),
		};
		if (has_fill) return { w, fill: fillStyle(r, version), ...extra };
		return { w, c: r.rgba(), ...extra };
	});
}

/** Reads shape records and returns the drawing in order: fills, then lines, per style block. */
function shapeRecords(r, version, fills, lines) {
	let fill_bits = r.ub(4);
	let line_bits = r.ub(4);
	const blocks = [];
	let block = { fills, lines, edges: [] };
	blocks.push(block);
	let [x, y, f0, f1, l] = [0, 0, 0, 0, 0];
	for (;;) {
		if (!r.ub(1)) {
			const flags = r.ub(5);
			if (!flags) break;
			if (flags & 1) {
				const n = r.ub(5);
				x = r.sb(n);
				y = r.sb(n);
			}
			if (flags & 2) f0 = r.ub(fill_bits);
			if (flags & 4) f1 = r.ub(fill_bits);
			if (flags & 8) l = r.ub(line_bits);
			if (flags & 16) {
				block = {
					fills: fillStyles(r, version),
					lines: lineStyles(r, version),
					edges: [],
				};
				blocks.push(block);
				r.align();
				fill_bits = r.ub(4);
				line_bits = r.ub(4);
			}
		} else {
			const [px, py] = [x, y];
			let control = null;
			if (r.ub(1)) {
				const n = r.ub(4) + 2;
				if (r.ub(1)) {
					x += r.sb(n);
					y += r.sb(n);
				} else if (r.ub(1)) y += r.sb(n);
				else x += r.sb(n);
			} else {
				const n = r.ub(4) + 2;
				const [cx, cy] = [x + r.sb(n), y + r.sb(n)];
				control = [cx, cy];
				x = cx + r.sb(n);
				y = cy + r.sb(n);
			}
			block.edges.push({ px, py, control, x, y, f0, f1, l });
		}
	}
	r.align();
	return blocks;
}

/** Joins loose edges end to end, so a fill's outline becomes closed contours. */
function chain(edges, ordered) {
	const paths = [];
	const key = (x, y) => `${x},${y}`;
	if (ordered) {
		let current = null;
		for (const e of edges) {
			if (!current || current.x !== e.px || current.y !== e.py) {
				current = { d: `M${e.px} ${e.py}` };
				paths.push(current);
			}
			current.d += segment(e);
			current.x = e.x;
			current.y = e.y;
		}
		return paths.map((p) => p.d).join('');
	}
	const by_start = new Map();
	for (const e of edges) {
		const k = key(e.px, e.py);
		if (!by_start.has(k)) by_start.set(k, []);
		by_start.get(k).push(e);
	}
	let d = '';
	for (const first of edges) {
		if (first.used) continue;
		first.used = true;
		d += `M${first.px} ${first.py}${segment(first)}`;
		let [x, y] = [first.x, first.y];
		while (x !== first.px || y !== first.py) {
			const next = by_start.get(key(x, y))?.find((e) => !e.used);
			if (!next) break;
			next.used = true;
			d += segment(next);
			x = next.x;
			y = next.y;
		}
		d += 'Z';
	}
	return d;
}
function segment(e) {
	return e.control ? `Q${e.control[0]} ${e.control[1]} ${e.x} ${e.y}` : `L${e.x} ${e.y}`;
}

function toLayers(blocks) {
	const layers = [];
	for (const { fills, lines, edges } of blocks) {
		fills.forEach((fill, i) => {
			const own = [];
			for (const e of edges) {
				if (e.f0 === e.f1) continue;
				if (e.f1 === i + 1) own.push({ ...e });
				if (e.f0 === i + 1)
					own.push({ px: e.x, py: e.y, control: e.control, x: e.px, y: e.py });
			}
			if (own.length) layers.push({ ...fill, d: chain(own, false) });
		});
		lines.forEach((line, i) => {
			const own = edges.filter((e) => e.l === i + 1);
			if (own.length) layers.push({ ...line, d: chain(own, true) });
		});
	}
	return layers;
}

function defineShape(r, version) {
	const id = r.u16();
	const bounds = r.rect();
	if (version === 4) {
		r.rect();
		r.u8();
	}
	const fills = fillStyles(r, version);
	const lines = lineStyles(r, version);
	r.align();
	chars.set(id, {
		t: 'shape',
		r: bounds,
		l: toLayers(shapeRecords(r, version, fills, lines)),
	});
}

/**
 * A shape tween: the same outline at its start and its end. Kept as both ends
 * until the timelines have been read, then drawn out once for every step used.
 */
const morphs = new Map();
function defineMorph(r) {
	const id = r.u16();
	const [from, to] = [r.rect(), r.rect()];
	const offset = r.u32();
	const end_edges = r.pos + offset;
	let count = r.u8();
	if (count === 255) count = r.u16();
	const fills = Array.from({ length: count }, () => {
		const type = r.u8();
		if (type !== 0) throw new Error(`Morph fill ${type}`);
		return [r.rgba(), r.rgba()];
	});
	count = r.u8();
	const lines = Array.from({ length: count }, () => ({
		w: [r.u16(), r.u16()],
		c: [r.rgba(), r.rgba()],
	}));
	const a = shapeRecords(r, 3, fills, lines)[0].edges;
	const b = shapeRecords(new Reader(r.b, end_edges), 3, [], [])[0].edges;
	morphs.set(id, { from, to, fills, lines, a, b });
}
function drawMorph({ from, to, fills, lines, a, b }, ratio) {
	const t = ratio / 65535;
	const mix = (x, y) => Math.round(x + (y - x) * t);
	const mixColor = ([x, y]) => {
		const parts = (h) =>
			(h.length === 7 ? `${h}ff` : h).match(/[0-9a-f]{2}/g).map((v) => parseInt(v, 16));
		const [p, q] = [parts(x), parts(y)];
		return hex(...p.map((v, i) => mix(v, q[i])));
	};
	const middle = (e) => e.control ?? [(e.px + e.x) / 2, (e.py + e.y) / 2];
	const edges = a.map((e, i) => {
		const o = b[i];
		const straight = !e.control && !o.control;
		const [m, n] = [middle(e), middle(o)];
		return {
			px: mix(e.px, o.px),
			py: mix(e.py, o.py),
			x: mix(e.x, o.x),
			y: mix(e.y, o.y),
			control: straight ? null : [mix(m[0], n[0]), mix(m[1], n[1])],
			f0: e.f0,
			f1: e.f1,
			l: e.l,
		};
	});
	return {
		t: 'shape',
		r: from.map((v, i) => mix(v, to[i])),
		l: toLayers([
			{
				fills: fills.map((c) => ({ c: mixColor(c) })),
				lines: lines.map((l) => ({ w: mix(...l.w), c: mixColor(l.c) })),
				edges,
			},
		]),
	};
}

function defineFont(r, version, end) {
	const id = r.u16();
	const flags = r.u8();
	r.u8(); // language
	const name_length = r.u8();
	const name = r.b.toString('utf8', r.pos, r.pos + name_length).replace(/\0/g, '');
	r.pos += name_length;
	const count = r.u16();
	const wide_offsets = flags & 8;
	const wide_codes = flags & 4;
	const table = r.pos;
	const offsets = Array.from({ length: count }, () => (wide_offsets ? r.u32() : r.u16()));
	const code_offset = count || end > r.pos ? (wide_offsets ? r.u32() : r.u16()) : 0;
	const glyphs = offsets.map((offset) => {
		const g = new Reader(r.b, table + offset);
		const [block] = shapeRecords(g, 1, [{ c: '#000' }], []);
		const own = block.edges.flatMap((e) => {
			const out = [];
			if (e.f1 && !e.f0) out.push({ ...e });
			if (e.f0 && !e.f1)
				out.push({ px: e.x, py: e.y, control: e.control, x: e.px, y: e.py });
			return out;
		});
		return chain(own, false);
	});
	r.pos = table + code_offset;
	const codes = Array.from({ length: count }, () => (wide_codes ? r.u16() : r.u8()));
	let advances = [];
	let [ascent, descent, leading] = [0, 0, 0];
	if (flags & 0x80) {
		[ascent, descent, leading] = [r.u16(), r.u16(), r.s16()];
		advances = Array.from({ length: count }, () => r.s16());
	}
	// Font 3 glyphs are drawn on a grid 20 times finer than font 2's.
	const em = version === 3 ? 20480 : 1024;
	fonts.set(id, {
		name,
		em,
		glyphs,
		codes,
		advances,
		ascent,
		descent,
		leading,
		bold: !!(flags & 1),
	});
}

function defineText(r, version) {
	const id = r.u16();
	const bounds = r.rect();
	const m = r.matrix();
	const glyph_bits = r.u8();
	const advance_bits = r.u8();
	let [font, height, color, x, y] = [null, 0, '#000000', 0, 0];
	const runs = [];
	for (;;) {
		const flags = r.u8();
		if (!flags) break;
		if (flags & 8) font = r.u16();
		if (flags & 4) color = version === 2 ? r.rgba() : r.rgb();
		if (flags & 1) x = r.s16();
		if (flags & 2) y = r.s16();
		if (flags & 8) height = r.u16();
		const count = r.u8();
		const glyphs = [];
		for (let i = 0; i < count; i++) {
			const index = r.ub(glyph_bits);
			glyphs.push([index, x]);
			x += r.sb(advance_bits);
		}
		r.align();
		runs.push({ font, color, h: height, y, g: glyphs });
	}
	chars.set(id, { t: 'text', r: bounds, m, runs });
}

function defineEditText(r) {
	const id = r.u16();
	const bounds = r.rect();
	r.align();
	const f1 = r.u8();
	const f2 = r.u8();
	const out = { t: 'field', r: bounds };
	if (f1 & 1) out.font = r.u16();
	if (f2 & 0x80) out.font_class = r.str();
	if (f1 & 1 || f2 & 0x80) out.h = r.u16();
	if (f1 & 4) out.c = r.rgba();
	if (f1 & 2) r.u16();
	if (f2 & 0x20) {
		out.align = r.u8();
		out.left = r.u16();
		out.right = r.u16();
		r.u16();
		out.leading = r.s16();
	}
	r.str();
	if (f1 & 0x80) out.text = r.str();
	if (f1 & 0x40) out.wrap = 1;
	if (f2 & 2) out.html = 1;
	chars.set(id, out);
}

function filters(r) {
	const count = r.u8();
	return Array.from({ length: count }, () => {
		const type = r.u8();
		if (type === 0 || type === 2) {
			const color = r.rgba();
			const [bx, by] = [r.fixed(), r.fixed()];
			let [angle, distance] = [0, 0];
			if (type === 0) [angle, distance] = [r.fixed(), r.fixed()];
			const strength = r.fixed8();
			const flags = r.u8();
			return {
				type: type === 0 ? 'shadow' : 'glow',
				color,
				bx,
				by,
				...(type === 0 ? { angle: round(angle), distance: round(distance) } : {}),
				strength,
				...(flags & 0x80 ? { inner: 1 } : {}),
				...(flags & 0x40 ? { knockout: 1 } : {}),
			};
		}
		if (type === 1) {
			const [bx, by] = [r.fixed(), r.fixed()];
			r.u8();
			return { type: 'blur', bx, by };
		}
		if (type === 3) {
			r.pos += 4 + 4 + 16 + 2 + 1;
			return { type: 'bevel' };
		}
		if (type === 4 || type === 7) {
			const n = r.u8();
			r.pos += n * 5 + 16 + 2 + 1;
			return { type: type === 4 ? 'gradient-glow' : 'gradient-bevel' };
		}
		if (type === 6) {
			const m = Array.from({ length: 20 }, () => {
				const v = r.b.readFloatLE(r.pos);
				r.pos += 4;
				return round(v);
			});
			return { type: 'color', m };
		}
		throw new Error(`Filter ${type}`);
	});
}

function placeObject(r, version, end) {
	if (version === 1) {
		const c = r.u16();
		const d = r.u16();
		const m = r.matrix();
		const x = r.pos < end ? r.cxform(false) : null;
		return { d, c, m, ...(x ? { x } : {}) };
	}
	const f = r.u8();
	const f3 = version >= 3 ? r.u8() : 0;
	const op = { d: r.u16() };
	if (f3 & 8 || (f3 & 16 && f & 2)) r.str();
	if (f & 2) op.c = r.u16();
	if (f & 1) op.mv = 1;
	if (f & 4) op.m = r.matrix();
	if (f & 8) op.x = r.cxform(true) ?? [1, 1, 1, 1];
	if (f & 16) op.ratio = r.u16();
	if (f & 32) op.n = r.str();
	if (f & 64) op.clip = r.u16();
	if (f3 & 1) op.fx = filters(r);
	if (f3 & 2) op.blend = r.u8();
	if (f3 & 4) r.u8();
	if (f3 & 32) op.hide = r.u8() ? undefined : 1;
	return op;
}

function defineButton2(r, end) {
	const id = r.u16();
	r.u8();
	const action_offset = r.u16();
	const stop = action_offset ? r.pos - 2 + action_offset : end;
	const records = [];
	while (r.pos < stop) {
		const flags = r.u8();
		if (!flags) break;
		const c = r.u16();
		const d = r.u16();
		const m = r.matrix();
		const x = r.cxform(true);
		const fx = flags & 16 ? filters(r) : null;
		if (flags & 32) r.u8();
		records.push({ s: flags & 15, c, d, m, ...(x ? { x } : {}), ...(fx ? { fx } : {}) });
	}
	chars.set(id, { t: 'button', recs: records });
}

/** Reads tags until END and returns the timeline they describe. */
function timeline(r, limit, frame_total, sprite) {
	const frames = [];
	const labels = {};
	let ops = [];
	while (r.pos < limit) {
		const head = r.u16();
		const code = head >> 6;
		let length = head & 63;
		if (length === 63) length = r.u32();
		const end = r.pos + length;
		const b = new Reader(r.b, r.pos);
		switch (code) {
			case 0:
				r.pos = end;
				if (sprite)
					return {
						t: 'sprite',
						n: frame_total,
						f: frames,
						...(Object.keys(labels).length ? { labels } : {}),
					};
				break;
			case 1:
				frames.push(ops);
				ops = [];
				break;
			case 2:
			case 22:
			case 32:
			case 83:
				defineShape(b, { 2: 1, 22: 2, 32: 3, 83: 4 }[code]);
				break;
			case 4:
			case 26:
			case 70: {
				const op = placeObject(b, { 4: 1, 26: 2, 70: 3 }[code], end);
				ops.push(op);
				break;
			}
			case 5:
				b.u16();
				ops.push({ d: b.u16(), rm: 1 });
				break;
			case 28:
				ops.push({ d: b.u16(), rm: 1 });
				break;
			case 11:
			case 33:
				defineText(b, code === 11 ? 1 : 2);
				break;
			case 37:
				defineEditText(b);
				break;
			case 48:
			case 75:
				defineFont(b, code === 48 ? 2 : 3, end);
				break;
			case 34:
				defineButton2(b, end);
				break;
			case 39: {
				const id = b.u16();
				const total = b.u16();
				chars.set(id, timeline(b, end, total, true));
				break;
			}
			case 43:
				labels[b.str()] = frames.length + 1;
				break;
			case 60: {
				const id = b.u16();
				chars.set(id, { t: 'video', n: b.u16(), w: b.u16(), h: b.u16() });
				break;
			}
			case 14: {
				const id = b.u16();
				chars.set(id, { t: 'sound' });
				break;
			}
			case 15:
				ops.push({ sound: b.u16(), stop: (b.u8() >> 5) & 1 || undefined });
				break;
			case 76: {
				const count = b.u16();
				for (let i = 0; i < count; i++) {
					const id = b.u16();
					classes[b.str()] = id;
				}
				break;
			}
			case 86: {
				const scenes = b.eu32();
				for (let i = 0; i < scenes; i++) {
					b.eu32();
					b.str();
				}
				const count = b.eu32();
				for (let i = 0; i < count; i++) {
					const at = b.eu32();
					labels[b.str()] = at + 1;
				}
				break;
			}
			case 6:
			case 20:
			case 21:
			case 35:
			case 36:
			case 90:
				chars.set(b.u16(), { t: 'bitmap' });
				break;
			case 46:
				defineMorph(b);
				break;
			case 84:
				throw new Error('DefineMorphShape2 is not supported');
		}
		r.pos = end;
	}
	return {
		t: 'sprite',
		n: frame_total,
		f: frames,
		...(Object.keys(labels).length ? { labels } : {}),
	};
}

const head = new Reader(raw, 8);
const stage = head.rect();
head.u8();
const fps = head.u8();
const total_frames = head.u16();
const root = timeline(head, raw.length, total_frames, false);

// Shape tweens become one shape per step, so the player never sees a morph.
if (morphs.size) {
	const steps = new Map();
	let next_id = 70000;
	const placed = [root, ...chars.values()].filter((c) => c.t === 'sprite');
	for (const timeline of placed) {
		const at_depth = new Map();
		for (const op of timeline.f.flat()) {
			if (op.rm) at_depth.delete(op.d);
			if (op.c !== undefined) at_depth.set(op.d, op.c);
			const id = at_depth.get(op.d);
			if (op.rm || !morphs.has(id)) continue;
			if (op.c === undefined && op.ratio === undefined) continue;
			const key = `${id}:${op.ratio ?? 0}`;
			if (!steps.has(key)) {
				steps.set(key, next_id);
				chars.set(next_id++, drawMorph(morphs.get(id), op.ratio ?? 0));
			}
			op.c = steps.get(key);
			op.mv = 1;
			delete op.ratio;
		}
	}
}

// Follow what the wanted symbols place, and keep only that.
const wanted = new Set();
// A font without advances was the computer's own: the field keeps its name instead.
for (const char of chars.values()) {
	const font = char.t === 'field' ? fonts.get(char.font) : null;
	if (font && !font.advances.length) char.face = font.name;
}

/** Font id → the glyphs static text uses. --fonts keeps those fonts whole, for text set in code. */
const used_glyphs = new Map();
const whole_fonts =
	typeof flag('--fonts') === 'string' ? flag('--fonts').split(',').map(Number) : [];
function follow(id) {
	if (wanted.has(id)) return;
	const c = chars.get(id);
	if (!c) return;
	wanted.add(id);
	followChar(c);
}
function followChar(c) {
	if (c.t === 'sprite') {
		for (const frame of c.f)
			for (const op of frame) {
				if (op.c !== undefined) follow(op.c);
				if (op.sound !== undefined) follow(op.sound);
			}
	}
	if (c.t === 'button') for (const rec of c.recs) follow(rec.c);
	if (c.t === 'shape')
		for (const layer of c.l) if (layer.b !== undefined) follow(layer.b);
	if (c.t === 'text')
		for (const run of c.runs) {
			if (!used_glyphs.has(run.font)) used_glyphs.set(run.font, new Set());
			for (const [i] of run.g) used_glyphs.get(run.font).add(i);
		}
}
const exported = Object.fromEntries(
	Object.entries(classes)
		.filter(([, id]) => id !== 0)
		.filter(([name]) => !keep || keep.includes(name)),
);
// Bitmaps carry their original size, so the site can serve them smaller.
if (typeof flag('--images') === 'string') {
	for (const file of readdirSync(flag('--images'))) {
		const c = chars.get(parseInt(file));
		if (c?.t !== 'bitmap') continue;
		const size = execFileSync('ffprobe', [
			...['-v', 'error', '-show_entries', 'stream=width,height', '-of', 'csv=p=0'],
			join(flag('--images'), file),
		]);
		[c.w, c.h] = String(size).trim().split(',').map(Number);
	}
}
for (const id of Object.values(exported)) follow(id);
for (const name of keep ?? []) if (/^\d+$/.test(name)) follow(Number(name));
if (with_root) followChar(root);

const out = {
	w: (stage[2] - stage[0]) / 20,
	h: (stage[3] - stage[1]) / 20,
	fps,
	classes: exported,
	chars: Object.fromEntries(
		[...wanted].sort((a, b) => a - b).map((id) => [id, chars.get(id)]),
	),
	fonts: Object.fromEntries(
		[...new Set([...used_glyphs.keys(), ...whole_fonts])].map((id) => {
			const font = fonts.get(id);
			const whole = whole_fonts.includes(id);
			const indexes = whole
				? font.glyphs.map((_, i) => i)
				: [...used_glyphs.get(id)].sort((a, b) => a - b);
			return [
				id,
				{
					em: font.em,
					g: Object.fromEntries(indexes.map((i) => [i, font.glyphs[i]])),
					...(whole
						? {
								ascent: font.ascent,
								descent: font.descent,
								leading: font.leading,
								// Character code → [glyph, advance].
								codes: Object.fromEntries(
									font.codes.map((c, i) => [c, [i, font.advances[i]]]),
								),
							}
						: {}),
				},
			];
		}),
	),
	...(with_root ? { root } : {}),
};
writeFileSync(out_path, JSON.stringify(out));

const kinds = {};
for (const id of wanted) kinds[chars.get(id).t] = (kinds[chars.get(id).t] ?? 0) + 1;
console.log(out_path, `${(JSON.stringify(out).length / 1024).toFixed(0)} KB`, kinds);
console.log('classes', exported);
console.log(
	'fonts',
	[...fonts].map(
		([id, f]) => `${id} ${f.name}${f.bold ? ' bold' : ''} ${f.glyphs.length} glyphs`,
	),
);
