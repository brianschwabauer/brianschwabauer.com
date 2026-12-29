import adapter from '@sveltejs/adapter-cloudflare';
import { vitePreprocess } from '@sveltejs/vite-plugin-svelte';
import { sveltekit } from '@sveltejs/kit/vite';
import { defineConfig } from 'vite';

// This config runs in Node, but the project deliberately has no @types/node:
// pulling it in would put Buffer/process/NodeJS.Timeout into the global scope
// of the worker and browser code too, where they don't exist. Declare the one
// Node global this file actually uses instead — it's local to this module.
declare const process: { env: Record<string, string | undefined> };

// In development, /api/images/* and /cdn/image/* are proxied to a separate
// wrangler dev instance (see wrangler.images.jsonc + `pnpm dev:images`) that
// can run the @delightstack/images Cloudflare Container locally. In
// production both routes are served by the same image-worker, reached via
// the IMAGE_PROCESSOR service binding from the main worker.
//
// Dev ports: this project owns the 5210–5219 block (`system dev ports`):
// 5210 site, 5211 image worker, 5212 its inspector. DEV_PORT moves the whole
// block (`system dev` sets it for a worktree's copy); the worker's two are
// passed by `pnpm dev:images` and mirrored in wrangler.images.jsonc.
const DEV_PORT = Number(process.env.DEV_PORT) || 5210;
const IMAGE_WORKER_URL = process.env.IMAGE_WORKER_URL || `http://127.0.0.1:${DEV_PORT + 1}`;

export default defineConfig({
	plugins: [
		// SvelteKit 3 takes what used to live in svelte.config.js here.
		sveltekit({
			preprocess: vitePreprocess(),
			compilerOptions: {
				experimental: {
					async: true,
				},
			},
			// The about page pulls in ~45 per-component CSS chunks, most under a few
			// KB — as external <link>s they render-block behind dozens of extra
			// round-trips. Inlining everything under 6KB collapses that to a handful
			// of requests (only the big shared sheets stay external and cacheable)
			// at the cost of ~100KB raw (~15KB gzipped) added to the HTML.
			inlineStyleThreshold: 6144,
			// Workers Builds sets the commit SHA, so /_app/version.json names the
			// commit a deploy came from; the route-check workflow waits for it.
			// Without it (local builds) SvelteKit falls back to a build timestamp.
			version: { name: process.env.WORKERS_CI_COMMIT_SHA || undefined },
			adapter: adapter({
				routes: {
					include: ['/*'],
					exclude: ['<all>'],
				},
				platformProxy: {
					configPath: 'wrangler.jsonc',
					persist: true,
				},
			}),
		}),
	],
	// @delightstack/components ships raw .svelte files in its published dist. They're
	// compiled by vite-plugin-svelte on demand, so keep them out of Vite's esbuild
	// dependency pre-bundling — its scanner can't parse Svelte sources.
	optimizeDeps: {
		exclude: [
			'@delightstack/components',
			'@delightstack/components/actions',
			'@delightstack/components/display',
			'@delightstack/components/feedback',
			'@delightstack/components/form',
			'@delightstack/components/media',
			'@delightstack/components/navigation',
		],
	},
	server: {
		port: DEV_PORT,
		// Fail loudly rather than drifting to the next free port — a silent
		// shift would put the site somewhere the printed URL and OAuth
		// callbacks don't expect.
		strictPort: true,
		proxy: {
			'/api/images': { target: IMAGE_WORKER_URL, changeOrigin: true },
			'/cdn/image': { target: IMAGE_WORKER_URL, changeOrigin: true },
		},
	},
});
