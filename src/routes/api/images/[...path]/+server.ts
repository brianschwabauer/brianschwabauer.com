import { error } from '@sveltejs/kit';
import type { RequestHandler } from './$types';
import { forwardToImageWorker } from '#lib/server/imageProxy.ts';

function isAdmin(locals: App.Locals): boolean {
	return (locals.session?.user as { role?: string } | undefined)?.role === 'admin';
}

export const GET: RequestHandler = async ({ request, locals }) => {
	if (!isAdmin(locals)) throw error(403, 'Unauthorized');
	return forwardToImageWorker(request);
};

export const PATCH: RequestHandler = async ({ request, locals }) => {
	if (!isAdmin(locals)) throw error(403, 'Unauthorized');
	return forwardToImageWorker(request);
};

export const DELETE: RequestHandler = async ({ request, locals }) => {
	if (!isAdmin(locals)) throw error(403, 'Unauthorized');
	return forwardToImageWorker(request);
};
