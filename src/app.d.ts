declare global {
	namespace App {
		interface Locals {
			session: import('@auth/sveltekit').Session | null;
			auth?: () => Promise<import('@auth/sveltekit').Session | null>;
		}
	}
}

export {};
