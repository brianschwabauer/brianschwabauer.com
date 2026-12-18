/**
 * Turns a server-rendered page into Markdown for AI readers (/index.md,
 * /extended-cut.md). The story pages are several hundred KB of HTML, most of
 * it markup, SVG and inline styles, which agents give up on part way through.
 *
 * Reads <main> only. Headings, paragraphs, lists, captions, links and images
 * with alt text come through; scripts, SVG, form controls, `aria-hidden`
 * subtrees and anything marked `data-md="skip"` are dropped. A video player
 * becomes one line with its title.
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
	'audio',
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
		// Drawn visuals (a cassette, a flying year): their label describes a
		// picture, not content.
		a.role === 'img' ||
		'hidden' in a ||
		a['data-md'] === 'skip'
	);
}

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
		const inner = () => node.children.map((c) => this.inline(c)).join('');
		switch (node.tag) {
			case 'br':
				return ' ';
			case 'button':
				// Control labels ("Play", "Next") aren't content.
				return '';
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
		let hasProse = false;
		const end = () => {
			if (hasProse) this.paragraph(run);
			run = '';
			hasProse = false;
		};
		for (const c of el.children) {
			if (typeof c !== 'string' && skipped(c)) continue;
			if (typeof c === 'string' || (INLINE.has(c.tag) && !hasBlock(c))) {
				run += this.inline(c);
				if (prose(c).trim()) hasProse = true;
			} else {
				end();
				this.block(c);
			}
		}
		end();
	}

	list(el: Element, marker: (i: number) => string) {
		const items: string[] = [];
		for (const c of el.children) {
			if (typeof c === 'string' || skipped(c)) continue;
			if (c.tag !== 'li' || hasBlock(c)) {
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
			this.paragraph(
				this.inline({ ...el, tag: 'span' }),
				'#'.repeat(Number(tag[1])) + ' ',
			);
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
			case 'button':
				// A control's label isn't content, but a picture inside it is.
				for (const img of findAll(el, 'img')) this.image(img);
				return;
			case 'a': {
				// A card-style link wrapping blocks: its content, then the link.
				this.children(el);
				const href = el.attrs.href ?? '';
				if (href && !href.startsWith('#')) {
					const label = collapse(el.attrs['aria-label'] ?? '') || 'Link';
					this.blocks.push(`[${label}](${this.url(href)})`);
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
	const description =
		find(head ?? root, (el) => el.tag === 'meta' && el.attrs.name === 'description')
			?.attrs.content ?? '';
	const main =
		find(root, (el) => el.tag === 'main') ?? find(root, (el) => el.tag === 'body');

	const converter = new Converter(pageUrl);
	if (main) converter.children(main);

	const yaml = (s: string) => JSON.stringify(collapse(s));
	const front = [
		'---',
		`title: ${yaml(title)}`,
		description && `description: ${yaml(description)}`,
		`url: ${pageUrl}`,
		'---',
	].filter(Boolean);
	return `${front.join('\n')}\n\n${converter.blocks.join('\n\n')}\n`;
}
