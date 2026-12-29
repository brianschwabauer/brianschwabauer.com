/**
 * Turns a server-rendered page into Markdown for AI readers: every public
 * page has a twin at its path + `.md` (`/index.md` for the home page), served
 * by `markdownHandle` in hooks.server.ts. The story pages are several hundred
 * KB of HTML, most of it markup, SVG and inline styles, which agents give up
 * on part way through.
 *
 * Reads <main> only. Headings, paragraphs, lists, captions, links and images
 * with alt text come through (a figure's caption stands in for missing alt
 * text); scripts, SVG, form controls, `aria-hidden` subtrees, switched-off
 * live regions (`inert` with `aria-live`) and anything marked
 * `data-md="skip"` are dropped. A video player or audio clip
 * becomes one line, a form becomes the list of its fields, a card whose link
 * wraps a heading becomes a linked heading, and a card that opens a dialog
 * keeps its text. Blog posts get their dates and tags in the front matter,
 * from the `article:*` meta tags. (Not the modified date: the 2015 posts all
 * read "modified 2026" from their import.)
 *
 * A small tokenizer instead of a DOM: Workers have no DOMParser, and
 * HTMLRewriter doesn't exist in the Node dev server. Svelte's SSR output is
 * regular enough (quoted attributes, closed tags) for this to be reliable.
 */

interface Element {
	tag: string;
	attrs: Record<string, string>;
	children: Node[];
}
type Node = Element | string;

const VOID = new Set([
	'area',
	'base',
	'br',
	'col',
	'embed',
	'hr',
	'img',
	'input',
	'link',
	'meta',
	'source',
	'track',
	'wbr',
]);
const RAW_TEXT = new Set(['script', 'style', 'textarea', 'title']);
const INLINE = new Set([
	'a',
	'abbr',
	'b',
	'bdi',
	'bdo',
	'br',
	'cite',
	'code',
	'data',
	'dfn',
	'em',
	'i',
	'kbd',
	'label',
	'mark',
	'q',
	's',
	'samp',
	'small',
	'span',
	'strong',
	'sub',
	'sup',
	'time',
	'u',
	'var',
	'wbr',
	'button',
]);
const SKIP = new Set([
	'script',
	'style',
	'svg',
	'noscript',
	'template',
	'canvas',
	'iframe',
	'input',
	'select',
	'textarea',
	'nav',
	'object',
	'embed',
	'math',
]);

const ENTITIES: Record<string, string> = {
	amp: '&',
	lt: '<',
	gt: '>',
	quot: '"',
	apos: "'",
	nbsp: ' ',
	mdash: '—',
	ndash: '–',
	hellip: '…',
	rsquo: '’',
	lsquo: '‘',
	rdquo: '”',
	ldquo: '“',
	middot: '·',
	copy: '©',
	times: '×',
	deg: '°',
};

function decode(s: string) {
	return s.replace(/&(#x[0-9a-f]+|#\d+|[a-z]+);/gi, (m, e: string) => {
		if (e[0] === '#') {
			const code =
				e[1] === 'x' || e[1] === 'X' ? parseInt(e.slice(2), 16) : Number(e.slice(1));
			return Number.isFinite(code) ? String.fromCodePoint(code) : m;
		}
		return ENTITIES[e.toLowerCase()] ?? m;
	});
}

const TAG =
	/<(\/?)([a-zA-Z][\w:-]*)((?:\s+[^\s"'>/=]+(?:\s*=\s*(?:"[^"]*"|'[^']*'|[^\s"'=<>`]+))?)*)\s*(\/?)>/y;
const ATTR = /([^\s"'>/=]+)(?:\s*=\s*(?:"([^"]*)"|'([^']*)'|([^\s"'=<>`]+)))?/g;

function parse(html: string): Element {
	const root: Element = { tag: '#root', attrs: {}, children: [] };
	const stack: Element[] = [root];
	let i = 0;
	while (i < html.length) {
		const lt = html.indexOf('<', i);
		const top = stack[stack.length - 1];
		if (lt === -1) {
			top.children.push(decode(html.slice(i)));
			break;
		}
		if (lt > i) top.children.push(decode(html.slice(i, lt)));
		if (html.startsWith('<!--', lt)) {
			const end = html.indexOf('-->', lt + 4);
			i = end === -1 ? html.length : end + 3;
			continue;
		}
		if (html[lt + 1] === '!' || html[lt + 1] === '?') {
			const end = html.indexOf('>', lt);
			i = end === -1 ? html.length : end + 1;
			continue;
		}
		TAG.lastIndex = lt;
		const m = TAG.exec(html);
		if (!m) {
			top.children.push('<');
			i = lt + 1;
			continue;
		}
		i = TAG.lastIndex;
		const tag = m[2].toLowerCase();
		if (m[1]) {
			// Close the nearest open element with this name; anything left open
			// inside it closes with it.
			for (let d = stack.length - 1; d > 0; d--) {
				if (stack[d].tag === tag) {
					stack.length = d;
					break;
				}
			}
			continue;
		}
		const attrs: Record<string, string> = {};
		for (const a of m[3].matchAll(ATTR)) {
			attrs[a[1].toLowerCase()] = decode(a[2] ?? a[3] ?? a[4] ?? '');
		}
		const el: Element = { tag, attrs, children: [] };
		top.children.push(el);
		if (RAW_TEXT.has(tag)) {
			const close = html.toLowerCase().indexOf(`</${tag}`, i);
			const end = close === -1 ? html.length : close;
			el.children.push(tag === 'title' ? decode(html.slice(i, end)) : html.slice(i, end));
			const gt = html.indexOf('>', end);
			i = gt === -1 ? html.length : gt + 1;
			continue;
		}
		if (!m[4] && !VOID.has(tag)) stack.push(el);
	}
	return root;
}

function find(node: Element, test: (el: Element) => boolean): Element | null {
	for (const c of node.children) {
		if (typeof c === 'string') continue;
		if (test(c)) return c;
		const hit = find(c, test);
		if (hit) return hit;
	}
	return null;
}

function textOf(node: Node): string {
	if (typeof node === 'string') return node;
	if (skipped(node)) return '';
	return node.children.map(textOf).join('');
}

const collapse = (s: string) => s.replace(/\s+/g, ' ').trim();

function skipped(el: Element) {
	const a = el.attrs;
	return (
		SKIP.has(el.tag) ||
		a['aria-hidden'] === 'true' ||
		// A live region that is switched off (a carousel's status line): it
		// announces state and nobody hears it. Other inert subtrees stay,
		// they hold content that is only waiting for a click (a folded
		// player, the slides beside the current one).
		('inert' in a && 'aria-live' in a) ||
		// Drawn visuals (a cassette, a flying year): their label describes a
		// picture, not content.
		a.role === 'img' ||
		'hidden' in a ||
		a['data-md'] === 'skip'
	);
}

/**
 * A card that opens a dialog (a product, a shelf tile): its text previews what
 * the dialog holds, so it's content rather than a control label.
 */
const opensDialog = (el: Element) => el.attrs['aria-haspopup'] === 'dialog';

/** The delightstack video player: a group wrapping a <video>. */
function isVideoPlayer(el: Element) {
	return el.attrs.role === 'group' && find(el, (c) => c.tag === 'video') !== null;
}

function hasBlock(el: Element): boolean {
	for (const c of el.children) {
		if (typeof c === 'string' || skipped(c)) continue;
		if (!INLINE.has(c.tag) || hasBlock(c)) return true;
	}
	return false;
}

/**
 * Sibling elements with nothing between them (tag chips, a row of buttons, a
 * year and a runtime) read as one run-on word without a separator.
 */
const SEPARATED = new Set(['a', 'span', 'time']);
const SEPARATOR = ' · ';

function separates(prev: Node | null, next: Node, acc: string, text: string) {
	return (
		prev !== null &&
		typeof prev !== 'string' &&
		typeof next !== 'string' &&
		SEPARATED.has(prev.tag) &&
		SEPARATED.has(next.tag) &&
		/\S$/.test(acc) &&
		/^\S/.test(text)
	);
}

const isJumpLink = (el: Element) =>
	el.tag === 'a' && (el.attrs.href ?? '').startsWith('#');

/** Text outside in-page jump links ("Fast-forward to now"). */
function prose(node: Node): string {
	if (typeof node === 'string') return node;
	if (skipped(node) || isJumpLink(node)) return '';
	return node.children.map(prose).join('');
}

/** Wraps the text in a marker, keeping its outer whitespace outside it. */
function wrap(s: string, mark: string) {
	const m = /^(\s*)([\s\S]*?)(\s*)$/.exec(s)!;
	return m[2] ? `${m[1]}${mark}${m[2]}${mark}${m[3]}` : s;
}

class Converter {
	blocks: string[] = [];
	seenImages = new Set<string>();
	/** The heading inside a card-style link, which carries the link itself. */
	cardHeading: { el: Element; href: string; used: boolean } | null = null;
	/**
	 * Inside a card that opens a dialog, whose spans are stacked lines (a tag,
	 * a name, a description): the space between them separates them too.
	 */
	inCard = false;

	base: string;

	constructor(base: string) {
		this.base = base;
	}

	url(href: string) {
		try {
			return new URL(href, this.base).href;
		} catch {
			return href;
		}
	}

	inline(node: Node): string {
		if (typeof node === 'string') return node;
		if (skipped(node)) return '';
		const inner = () => this.join(node.children);
		switch (node.tag) {
			case 'br':
				return ' ';
			case 'audio':
				return '';
			case 'button': {
				// Control labels ("Play", "Next") aren't content, but a card's
				// preview of the dialog it opens is.
				if (!opensDialog(node)) return '';
				const outer = this.inCard;
				this.inCard = true;
				const text = inner();
				this.inCard = outer;
				return text;
			}
			case 'strong':
			case 'b':
				return wrap(inner(), '**');
			case 'em':
			case 'i':
				return wrap(inner(), '_');
			case 'code':
				return wrap(inner(), '`');
			case 'a': {
				const text = inner();
				const href = node.attrs.href ?? '';
				if (!href || href.startsWith('#') || href.startsWith('javascript:')) return text;
				const label = collapse(text) || node.attrs['aria-label'] || '';
				return label ? `[${label}](${this.url(href)})` : '';
			}
			default:
				return inner();
		}
	}

	/** Inline children, separated where siblings would run together. */
	join(nodes: Node[]) {
		let out = '';
		let gap = '';
		let prev: Node | null = null;
		for (const c of nodes) {
			if (typeof c !== 'string' && skipped(c)) continue;
			const text = this.inline(c);
			if (!text) continue;
			if (this.inCard && !text.trim()) {
				gap += text;
				continue;
			}
			out += separates(prev, c, out, text) ? SEPARATOR : gap;
			gap = '';
			out += text;
			prev = c;
		}
		return out + gap;
	}

	/** A converter for a nested part of the page, sharing the seen images. */
	sub() {
		const sub = new Converter(this.base);
		sub.seenImages = this.seenImages;
		return sub;
	}

	paragraph(text: string, prefix = '') {
		const t = collapse(text);
		if (t) this.blocks.push(prefix + t);
	}

	image(el: Element) {
		const alt = collapse(el.attrs.alt ?? '');
		const src = el.attrs.src;
		// Empty alt marks a decorative image.
		if (!alt || !src || src.startsWith('data:')) return;
		const url = this.url(src);
		if (this.seenImages.has(url)) return;
		this.seenImages.add(url);
		this.blocks.push(`![${alt.replace(/[[\]]/g, '')}](${url})`);
	}

	/**
	 * Children of a block element: runs of inline content become paragraphs. A
	 * run that is nothing but jump links is page navigation, and is dropped.
	 */
	children(el: Element) {
		let run = '';
		let gap = '';
		let hasProse = false;
		let prev: Node | null = null;
		const end = () => {
			if (hasProse) this.paragraph(run);
			run = '';
			gap = '';
			hasProse = false;
			prev = null;
		};
		for (const c of el.children) {
			if (typeof c !== 'string' && skipped(c)) continue;
			if (typeof c === 'string' || (INLINE.has(c.tag) && !hasBlock(c))) {
				const text = this.inline(c);
				if (!text) continue;
				if (this.inCard && !text.trim()) {
					gap += text;
					continue;
				}
				run += separates(prev, c, run, text) ? SEPARATOR : gap;
				gap = '';
				run += text;
				prev = c;
				if (prose(c).trim()) hasProse = true;
			} else {
				end();
				this.block(c);
			}
		}
		end();
	}

	list(el: Element, marker: (i: number) => string) {
		// A labelled list of short items (a card's tags) reads as one line.
		const label = collapse(el.attrs['aria-label'] ?? '');
		const lis = el.children.filter(
			(c): c is Element => typeof c !== 'string' && !skipped(c),
		);
		if (label && lis.every((c) => c.tag === 'li' && !hasBlock(c))) {
			const texts = lis
				.map((c) => collapse(this.inline({ ...c, tag: 'span' })))
				.filter(Boolean);
			if (texts.length) this.blocks.push(`${label}: ${texts.join(', ')}`);
			return;
		}
		const items: string[] = [];
		for (const c of el.children) {
			if (typeof c === 'string' || skipped(c)) continue;
			if (c.tag === 'li' && hasBlock(c)) {
				// Paragraphs (or a nested list) inside an item: the first block
				// takes the marker, the rest are indented under it.
				const sub = this.sub();
				sub.children(c);
				if (!sub.blocks.length) continue;
				const marker_text = marker(items.length);
				const pad = ' '.repeat(marker_text.length);
				const indent = (b: string) => b.replace(/\n/g, `\n${pad}`);
				const [first, ...rest] = sub.blocks;
				items.push(
					marker_text +
						indent(first) +
						rest.map((b) => `\n\n${pad}${indent(b)}`).join(''),
				);
				continue;
			}
			if (c.tag !== 'li') {
				// Rich list items render as their own blocks.
				if (items.length) this.blocks.push(items.join('\n'));
				items.length = 0;
				this.block(c);
				continue;
			}
			const t = collapse(this.inline({ ...c, tag: 'span' }));
			if (t) items.push(marker(items.length) + t);
		}
		if (items.length) this.blocks.push(items.join('\n'));
	}

	block(el: Element) {
		if (skipped(el)) return;
		const tag = el.tag;
		if (/^h[1-6]$/.test(tag)) {
			let text = collapse(this.inline({ ...el, tag: 'span' }));
			// A heading that's only a logo: its alt text is the heading.
			if (!text) text = collapse(find(el, (c) => c.tag === 'img')?.attrs.alt ?? '');
			if (text && this.cardHeading?.el === el) {
				text = `[${text}](${this.cardHeading.href})`;
				this.cardHeading.used = true;
			}
			this.paragraph(text, '#'.repeat(Number(tag[1])) + ' ');
			return;
		}
		if (el.attrs['data-video-title']) {
			// A blog post's video embed: a poster image until it's played.
			this.blocks.push(`_Video: ${collapse(el.attrs['data-video-title'])}_`);
			return;
		}
		if (isVideoPlayer(el)) {
			const title = find(el, (c) => (c.attrs.class ?? '').split(/\s+/).includes('title'));
			const name = collapse(title ? textOf(title) : '');
			this.blocks.push(name ? `_Video: ${name}_` : '_Video_');
			return;
		}
		switch (tag) {
			case 'img':
				this.image(el);
				return;
			case 'audio': {
				const src =
					el.attrs.src ?? find(el, (c) => c.tag === 'source' && !!c.attrs.src)?.attrs.src;
				if (src) {
					const url = this.url(src);
					const name = decodeURIComponent(new URL(url).pathname.split('/').pop() ?? '');
					this.blocks.push(`_Audio: [${name || 'clip'}](${url})_`);
				}
				return;
			}
			case 'figure': {
				const imgs = findAll(el, 'img');
				if (imgs.length !== 1 || !imgs[0].attrs.src) break;
				const url = this.url(imgs[0].attrs.src);
				// The whole figure repeats an image already shown (a post's cover
				// again in its body): its caption would be left orphaned.
				if (this.seenImages.has(url)) return;
				const cap = find(el, (c) => c.tag === 'figcaption');
				const caption =
					cap && !skipped(cap) ? collapse(this.inline({ ...cap, tag: 'span' })) : '';
				const alt = collapse(imgs[0].attrs.alt ?? '') || collapse(cap ? textOf(cap) : '');
				if (!alt) return;
				this.image({ ...imgs[0], attrs: { ...imgs[0].attrs, alt } });
				if (caption && caption !== alt) this.paragraph(caption);
				return;
			}
			case 'form': {
				// The fields, so a reader knows what the form asks for. It can't be
				// submitted from here, and its counters and hints aren't content.
				const fields = findAll(el, 'label')
					.map((l) => collapse(textOf(l)))
					.filter(Boolean);
				if (fields.length) this.blocks.push(`_Form fields: ${fields.join(', ')}_`);
				return;
			}
			case 'ul':
				this.list(el, () => '- ');
				return;
			case 'ol':
				this.list(el, (i) => `${i + 1}. `);
				return;
			case 'dl': {
				const lines: string[] = [];
				let term = '';
				const walk = (n: Element) => {
					for (const c of n.children) {
						if (typeof c === 'string' || skipped(c)) continue;
						if (c.tag === 'dt') term = collapse(this.inline({ ...c, tag: 'span' }));
						else if (c.tag === 'dd') {
							const d = collapse(this.inline({ ...c, tag: 'span' }));
							lines.push(term ? `- **${term}:** ${d}` : `- ${d}`);
							term = '';
						} else walk(c);
					}
				};
				walk(el);
				if (lines.length) this.blocks.push(lines.join('\n'));
				return;
			}
			case 'blockquote': {
				const start = this.blocks.length;
				this.children(el);
				for (let i = start; i < this.blocks.length; i++) {
					this.blocks[i] = this.blocks[i].replace(/^/gm, '> ');
				}
				return;
			}
			case 'hr':
				this.blocks.push('---');
				return;
			case 'button': {
				if (opensDialog(el)) {
					const outer = this.inCard;
					this.inCard = true;
					this.children(el);
					this.inCard = outer;
					return;
				}
				// A control's label isn't content, but a picture inside it is.
				for (const img of findAll(el, 'img')) this.image(img);
				return;
			}
			case 'a': {
				// A card-style link wrapping blocks. Its heading carries the link;
				// without one, the link follows the card's content.
				const href = el.attrs.href ?? '';
				const link = href && !href.startsWith('#') ? this.url(href) : '';
				const heading = link ? find(el, (c) => /^h[1-6]$/.test(c.tag)) : null;
				const outer = this.cardHeading;
				this.cardHeading = heading ? { el: heading, href: link, used: false } : null;
				const start = this.blocks.length;
				this.children(el);
				const used = this.cardHeading?.used ?? false;
				this.cardHeading = outer;
				if (used) {
					// The title leads the card, so its cover and date read as its own
					// rather than trailing the card before it.
					const at = this.blocks.findIndex((b, i) => i >= start && /^#+ \[/.test(b));
					if (at > start) this.blocks.splice(start, 0, ...this.blocks.splice(at, 1));
				} else if (link) {
					const label = collapse(el.attrs['aria-label'] ?? '') || 'Link';
					this.blocks.push(`[${label}](${link})`);
				}
				return;
			}
		}
		this.children(el);
	}
}

function findAll(el: Element, tag: string): Element[] {
	const out: Element[] = [];
	for (const c of el.children) {
		if (typeof c === 'string' || skipped(c)) continue;
		if (c.tag === tag) out.push(c);
		out.push(...findAll(c, tag));
	}
	return out;
}

/**
 * Markdown of a rendered page's <main>, headed by its title, description and
 * canonical URL. `pageUrl` resolves relative links and images.
 */
export function pageMarkdown(html: string, pageUrl: string): string {
	const root = parse(html);
	const head = find(root, (el) => el.tag === 'head');
	const title = collapse(textOf(find(head ?? root, (el) => el.tag === 'title') ?? ''));
	const metas = head ? findAll(head, 'meta') : [];
	const meta = (key: string) =>
		metas.find((el) => el.attrs.name === key || el.attrs.property === key)?.attrs
			.content ?? '';
	const description = meta('description');
	const day = (iso: string) => (/^\d{4}-\d{2}-\d{2}/.exec(iso) ?? [''])[0];
	const published = day(meta('article:published_time'));
	const tags = metas
		.filter((el) => el.attrs.property === 'article:tag' && el.attrs.content)
		.map((el) => el.attrs.content);
	const main =
		find(root, (el) => el.tag === 'main') ?? find(root, (el) => el.tag === 'body');

	const converter = new Converter(pageUrl);
	if (main) converter.children(main);

	const yaml = (s: string) => JSON.stringify(collapse(s));
	const front = [
		'---',
		`title: ${yaml(title)}`,
		description && `description: ${yaml(description)}`,
		published && `published: ${published}`,
		tags.length > 0 && `tags: [${tags.map(yaml).join(', ')}]`,
		`url: ${pageUrl}`,
		'---',
	].filter(Boolean);
	return `${front.join('\n')}\n\n${converter.blocks.join('\n\n')}\n`;
}
