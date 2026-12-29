// Types for the bindings adapter-cloudflare exposes through `cloudflare:workers`
// (emulated by the adapter in dev and preview; see wrangler.jsonc).
//
// Declared by hand rather than via `wrangler types` or the ambient
// @cloudflare/workers-types build: both put the Workers runtime's globals
// (Request, Response, caches...) over the DOM types in browser code too.
// This file must stay a script (no top-level import/export) so the
// `declare module` below is an ambient declaration, not an augmentation.
declare module 'cloudflare:workers' {
	import type {
		KVNamespace,
		D1Database,
		Ai,
		SendEmail,
		R2Bucket,
		Fetcher,
	} from '@cloudflare/workers-types';

	export interface Env {
		/** The deployed static files. */
		ASSETS: Fetcher;
		KV: KVNamespace;
		/** Chapter-reach counts (migrations/). */
		DB: D1Database;
		R2: R2Bucket;
		AI: Ai;
		SEND_EMAIL: SendEmail;
		// Service binding to the brianschwabauer-images worker.
		// In dev, vite proxies /api/images/* and /cdn/image/* directly to
		// localhost:5211 instead of going through this binding.
		IMAGE_PROCESSOR: Fetcher;
		ADMIN_EMAILS: string;
		CONTACT_FROM_EMAIL: string;
		CONTACT_TO_EMAIL: string;
		AUTH_SECRET: string;
		AUTH_GOOGLE_ID: string;
		AUTH_GOOGLE_SECRET: string;
		ANTHROPIC_API_KEY: string;
	}

	export const env: Env;
	export function waitUntil(promise: Promise<unknown>): void;
}
