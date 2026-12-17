import { error } from '@sveltejs/kit';
import type { RequestHandler } from './$types';
import Anthropic from '@anthropic-ai/sdk';
import { env } from 'cloudflare:workers';

function isAdmin(locals: App.Locals): boolean {
	return (locals.session?.user as { role?: string } | undefined)?.role === 'admin';
}

export const POST: RequestHandler = async ({ request, locals }) => {
	if (!isAdmin(locals)) throw error(403, 'Unauthorized');

	if (!env.ANTHROPIC_API_KEY) {
		throw error(500, 'AI service not configured');
	}

	const { outline, type = 'blog' } = await request.json();

	if (!outline || typeof outline !== 'string') {
		throw error(400, 'Outline is required');
	}

	try {
		const client = new Anthropic({ apiKey: env.ANTHROPIC_API_KEY });

		const systemPrompt =
			type === 'blog'
				? `You are a skilled technical writer helping to create blog posts.
				   Write in a conversational but professional tone.
				   Use clear, concise language and include practical examples where appropriate.
				   Format the output as HTML with proper headings (h2, h3), paragraphs, code blocks, and lists.
				   Do not include a title (h1) - that will be added separately.`
				: `You are helping to write timeline entries for a personal portfolio.
				   Write in first person, keeping entries concise but engaging.
				   Focus on key achievements, learnings, or memorable moments.
				   Format as a brief paragraph or two, using HTML for any formatting.`;

		const userPrompt =
			type === 'blog'
				? `Write a blog post based on this outline:\n\n${outline}`
				: `Write a timeline entry description based on this outline:\n\n${outline}`;

		const response = await client.messages.create({
			model: 'claude-sonnet-5-5',
			// Thinking is always on for this model and counts toward max_tokens, so
			// the cap leaves room for it; low effort keeps it short for a
			// single-shot writing task.
			max_tokens: 16000,
			output_config: { effort: 'low' },
			messages: [{ role: 'user', content: userPrompt }],
			system: systemPrompt,
		});

		// A decline is an HTTP 200 with no text; surface it as a failure, not an
		// empty result.
		if (response.stop_reason === 'refusal') {
			throw new Error(`Declined: ${response.stop_details?.category ?? 'no category'}`);
		}

		const textContent = response.content.find((block) => block.type === 'text');
		const generatedText = textContent?.type === 'text' ? textContent.text : '';

		return Response.json({ content: generatedText });
	} catch (err) {
		console.error('AI generation failed:', err);
		throw error(500, 'Failed to generate content');
	}
};
