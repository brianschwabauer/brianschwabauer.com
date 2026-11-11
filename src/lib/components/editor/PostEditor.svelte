<script lang="ts">
	import { onMount, untrack } from 'svelte';
	import { beforeNavigate, goto } from '$app/navigation';
	import { Button, alert } from '@delightstack/components/actions';
	import TitleEditor from './TitleEditor.svelte';
	import BodyEditor from './BodyEditor.svelte';
	import FeaturedImagePicker from './FeaturedImagePicker.svelte';
	import PillsBar from './PillsBar.svelte';
	import PostSettingsModal from './PostSettingsModal.svelte';
	import DraftGenerator from './DraftGenerator.svelte';
	import type { JSONContent } from '@tiptap/core';
	import type { ImageRecord } from '#lib/client/images.ts';
	import type { BlogPost } from '#lib/server/blog.ts';

	interface Props {
		/** `new` defers the API write until the first Save click; `edit` PATCHes
		    on save and uses `initialPost.slug` for delete/preview links. */
		mode: 'new' | 'edit';
		initialPost?: BlogPost | null;
		/** Server-rendered HTML of `initialPost.content`. Painted into the body
		    editor mount point so SSR shows real content immediately — TipTap
		    clears it and takes over on hydration. */
		initialContentHtml?: string;
		/** Pool of previously-used tags, surfaced as autocomplete suggestions. */
		tagSuggestions?: string[];
	}

	let {
		mode,
		initialPost = null,
		initialContentHtml = '',
		tagSuggestions = [],
	}: Props = $props();

	// Snapshot the post at mount so the unsaved-changes diff has a stable
	// reference point (the prop itself stays reactive).
	const initial = untrack(() => initialPost);
	const emptyDoc: JSONContent = {
		type: 'doc',
		content: [{ type: 'paragraph' }],
	};
	const initialContent: JSONContent =
		(initial?.content as JSONContent | undefined) ?? emptyDoc;

	let title = $state(initial?.title ?? '');
	let summary = $state(initial?.summary ?? initial?.aiSummary ?? '');
	let teaser = $state(initial?.teaser ?? '');
	let tags = $state<string[]>(initial?.tags ?? []);
	let status = $state<'draft' | 'published' | 'archived'>(initial?.status ?? 'draft');
	let content = $state<JSONContent>(initialContent);
	let contentText = $state(initial?.contentText ?? '');
	let featuredImage = $state<ImageRecord | null>(initial?.featuredImage ?? null);
	let coverFocalX = $state<number>(initial?.coverFocalX ?? 50);
	let coverFocalY = $state<number>(initial?.coverFocalY ?? 50);
	let slug = $state(initial?.slug ?? '');
	let publishedAt = $state<number | null>(initial?.publishedAt ?? null);
	// Optimistic-concurrency token: the updatedAt of the version this editor
	// last loaded or saved. Sent with every PATCH; a mismatch means another
	// tab changed the post and the server answers 409 instead of clobbering.
	let currentUpdatedAt = $state<number | null>(initial?.updatedAt ?? null);

	let deleting = $state(false);
	let error = $state('');
	let generatorOpen = $state(false);
	let settingsOpen = $state(false);

	let titleEditor: TitleEditor | undefined = $state();
	let bodyEditor: BodyEditor | undefined = $state();

	function snapshotOf(values: Record<string, unknown>): string {
		return JSON.stringify(values);
	}

	let savedSnapshot = $state(
		snapshotOf({
			title: initial?.title ?? '',
			summary: initial?.summary ?? initial?.aiSummary ?? '',
			teaser: initial?.teaser ?? '',
			tags: initial?.tags ?? [],
			status: initial?.status ?? 'draft',
			content: initialContent,
			featuredImagePath: initial?.featuredImage?.path ?? null,
			featuredImageAlt: initial?.featuredImage?.alt_text ?? null,
			coverFocalX: initial?.coverFocalX ?? 50,
			coverFocalY: initial?.coverFocalY ?? 50,
			slug: initial?.slug ?? '',
			publishedAt: initial?.publishedAt ?? null,
		}),
	);

	const currentSnapshot = $derived(
		snapshotOf({
			title,
			summary,
			teaser,
			tags,
			status,
			content,
			featuredImagePath: featuredImage?.path ?? null,
			featuredImageAlt: featuredImage?.alt_text ?? null,
			coverFocalX,
			coverFocalY,
			slug,
			publishedAt,
		}),
	);

	// In `new` mode there's nothing persisted yet, so the first Save is always
	// available — `hasChanges` would otherwise be false for an empty draft.
	const hasChanges = $derived(mode === 'new' ? true : savedSnapshot !== currentSnapshot);

	// "Would leaving lose work?" — differs from `hasChanges` in new mode, where
	// an untouched empty draft shouldn't trip the guard or get backed up.
	const dirty = $derived(
		mode === 'new'
			? Boolean(title.trim() || summary.trim() || teaser.trim() || contentText.trim())
			: savedSnapshot !== currentSnapshot,
	);

	// Set right before an intentional navigation (post-save redirect, delete,
	// user confirming "Discard") so the guard doesn't block it.
	let bypassGuard = false;

	beforeNavigate((nav) => {
		if (nav.shallow || !dirty || bypassGuard) return;
		if (nav.type === 'leave') {
			// Tab close / hard reload — the browser shows its own generic prompt.
			nav.cancel();
			return;
		}
		nav.cancel();
		const dest = nav.to?.url;
		(async () => {
			const ok = await alert({
				title: 'Discard unsaved changes?',
				message:
					'You have unsaved changes that will be lost if you leave. (A local backup is kept just in case.)',
				continue_text: 'Discard',
				destructive: true,
			});
			if (ok && dest) {
				bypassGuard = true;
				goto(dest);
			}
		})();
	});

	// ——— Local draft backup ———————————————————————————————————————————————
	// Debounced copy of the working state in localStorage so a crashed tab or
	// discarded browser session never loses a draft. Cleared on save/delete.
	const BACKUP_KEY = untrack(
		() => `admin-post-backup:${mode === 'new' ? 'new' : (initial?.slug ?? 'unknown')}`,
	);

	interface BackupData {
		title: string;
		summary: string;
		teaser: string;
		tags: string[];
		status: 'draft' | 'published' | 'archived';
		content: JSONContent;
		contentText: string;
		featuredImage: ImageRecord | null;
		coverFocalX: number;
		coverFocalY: number;
		slug: string;
		publishedAt: number | null;
	}

	function clearBackup() {
		try {
			localStorage.removeItem(BACKUP_KEY);
		} catch {
			// localStorage unavailable (private mode quota etc.) — backups are
			// best-effort only.
		}
	}

	$effect(() => {
		// Read both so the effect re-runs on any edit or save.
		const snap = currentSnapshot;
		const saved = savedSnapshot;
		const isDirty = mode === 'new' ? dirty : snap !== saved;
		const timeout = setTimeout(() => {
			try {
				if (!isDirty) {
					localStorage.removeItem(BACKUP_KEY);
					return;
				}
				const data: BackupData = {
					title,
					summary,
					teaser,
					tags,
					status,
					content,
					contentText,
					featuredImage,
					coverFocalX,
					coverFocalY,
					slug,
					publishedAt,
				};
				localStorage.setItem(BACKUP_KEY, JSON.stringify({ savedAt: Date.now(), data }));
			} catch {
				// Best-effort only.
			}
		}, 800);
		return () => clearTimeout(timeout);
	});

	onMount(async () => {
		let backup: { savedAt: number; data: BackupData } | null = null;
		try {
			const raw = localStorage.getItem(BACKUP_KEY);
			if (raw) backup = JSON.parse(raw);
		} catch {
			backup = null;
		}
		if (!backup?.data) return;
		// Only offer a restore when the backup actually differs from what the
		// server already has (stale backups from a completed save are noise).
		const d = backup.data;
		const backupSnapshot = snapshotOf({
			title: d.title,
			summary: d.summary,
			teaser: d.teaser,
			tags: d.tags,
			status: d.status,
			content: d.content,
			featuredImagePath: d.featuredImage?.path ?? null,
			featuredImageAlt: d.featuredImage?.alt_text ?? null,
			coverFocalX: d.coverFocalX,
			coverFocalY: d.coverFocalY,
			slug: d.slug,
			publishedAt: d.publishedAt,
		});
		if (backupSnapshot === savedSnapshot) {
			clearBackup();
			return;
		}
		const ok = await alert({
			title: 'Restore unsaved draft?',
			message: `A local backup from ${new Date(backup.savedAt).toLocaleString()} has changes that were never saved. Restore it?`,
			continue_text: 'Restore',
		});
		if (!ok) {
			clearBackup();
			return;
		}
		title = d.title;
		summary = d.summary;
		teaser = d.teaser;
		tags = d.tags;
		status = d.status;
		content = d.content;
		contentText = d.contentText;
		featuredImage = d.featuredImage;
		coverFocalX = d.coverFocalX;
		coverFocalY = d.coverFocalY;
		slug = d.slug;
		publishedAt = d.publishedAt;
		bodyEditor?.setContent(d.content);
	});

	const saveLabel = $derived.by(() => {
		const willPublish = status === 'published';
		if (mode === 'new') return willPublish ? 'Publish Post' : 'Create Draft';
		if (status === 'archived') return hasChanges ? 'Save Changes' : 'Archived';
		if (hasChanges) return willPublish ? 'Publish Changes' : 'Save Changes';
		return willPublish ? 'Published' : 'Saved';
	});

	// Shown inside <Button>'s loading state so the label tracks the spinner
	// (instead of flipping to "Published" the moment the PATCH resolves while
	// the spinner is still winding down).
	const savingLabel = $derived(status === 'published' ? 'Publishing…' : 'Saving…');

	function handleBodyUpdate(json: JSONContent, text: string) {
		content = json;
		contentText = text;
	}

	function handleGenerated(generatedHtml: string) {
		bodyEditor?.setContent(generatedHtml);
		content = bodyEditor?.getJSON() ?? emptyDoc;
		contentText = bodyEditor?.getText() ?? '';
	}

	function handleAiAction(_selected: string) {
		// AI lives in the bubble menu — for now it opens the same draft
		// generator modal so the author can describe what to do.
		generatorOpen = true;
	}

	async function handleSave() {
		// Validation failures throw so <Button>'s onclick-promise tracker
		// resets the spinner without flashing the success checkmark.
		if (!title.trim()) {
			error = 'A title is required before saving.';
			titleEditor?.focus();
			throw new Error(error);
		}
		// Slug is only required at save time in edit mode; in new mode the API
		// derives one from the title.
		if (mode === 'edit' && !slug.trim()) {
			error = 'A slug is required (open Settings to set one).';
			settingsOpen = true;
			throw new Error(error);
		}

		error = '';

		try {
			if (mode === 'new') {
				const res = await fetch('/api/blog', {
					method: 'POST',
					headers: { 'Content-Type': 'application/json' },
					body: JSON.stringify({
						title: title.trim(),
						summary: summary.trim() || null,
						teaser: teaser.trim() || null,
						tags,
						content,
						contentText,
						featuredImage,
						coverFocalX,
						coverFocalY,
						status,
						// Only send slug if the user explicitly set one; otherwise the
						// API derives it from the title.
						slug: slug.trim() || undefined,
						publishedAt,
					}),
				});
				if (!res.ok) {
					const body = (await res.json().catch(() => ({}))) as {
						message?: string;
					};
					throw new Error(body.message || 'Failed to create post');
				}
				const { post } = (await res.json()) as { post: { slug: string } };
				clearBackup();
				bypassGuard = true;
				// Replace the URL so Back doesn't return to /new with no content.
				await goto(`/admin/blog/${post.slug}`, {
					replace: true,
					refreshAll: true,
				});
				return;
			}

			// edit mode — PATCH the existing slug.
			const res = await fetch(`/api/blog/${initial?.slug}`, {
				method: 'PATCH',
				headers: { 'Content-Type': 'application/json' },
				body: JSON.stringify({
					title: title.trim(),
					summary: summary.trim() || null,
					teaser: teaser.trim() || null,
					tags,
					content,
					contentText,
					featuredImage,
					coverFocalX,
					coverFocalY,
					status,
					slug,
					publishedAt,
					expectedUpdatedAt: currentUpdatedAt ?? undefined,
				}),
			});
			if (!res.ok) {
				const body = (await res.json().catch(() => ({}))) as {
					message?: string;
				};
				throw new Error(body.message || 'Failed to save');
			}
			const { post } = await res.json();
			savedSnapshot = currentSnapshot;
			if (typeof post?.updatedAt === 'number') currentUpdatedAt = post.updatedAt;
			clearBackup();
			if (post?.slug && post.slug !== initial?.slug) {
				bypassGuard = true;
				goto(`/admin/blog/${post.slug}`, { refreshAll: true });
			}
		} catch (err) {
			error = err instanceof Error ? err.message : 'Something went wrong';
			throw err;
		}
	}

	async function handleDelete() {
		if (mode === 'new') {
			// No server-side row yet — just leave the page (the guard will ask
			// about unsaved content if there is any).
			goto('/admin');
			return;
		}

		// Non-archived posts get archived (soft, reversible) instead of deleted.
		// Only an already-archived post can be permanently removed.
		if (status !== 'archived') {
			const ok = await alert({
				title: 'Archive this post?',
				message:
					'The post will be hidden from the site but kept in the admin — you can restore or permanently delete it later.',
				continue_text: 'Archive',
			});
			if (!ok) return;
			deleting = true;
			try {
				status = 'archived';
				await handleSave();
				settingsOpen = false;
			} catch {
				// handleSave already set `error` — just stay on the page.
			} finally {
				deleting = false;
			}
			return;
		}

		const ok = await alert({
			title: 'Permanently delete this post?',
			message: 'This can’t be undone — the post will be removed permanently.',
			continue_text: 'Delete',
			destructive: true,
		});
		if (!ok) return;
		deleting = true;
		try {
			const res = await fetch(`/api/blog/${initial?.slug}`, {
				method: 'DELETE',
			});
			if (!res.ok) throw new Error('Failed to delete');
			clearBackup();
			bypassGuard = true;
			goto('/admin');
		} catch (err) {
			error = err instanceof Error ? err.message : 'Failed to delete';
			deleting = false;
		}
	}

	function focusBody() {
		bodyEditor?.focus();
	}

	// The preview link only makes sense once a real slug exists.
	const previewHref = $derived(initial?.slug ? `/blog/${slug || initial.slug}` : null);
	const docTitle = $derived(mode === 'new' ? title || 'New Post' : title || 'Edit Post');
</script>

<svelte:head>
	<title>{docTitle} — Admin</title>
</svelte:head>

<header class="edit-topbar">
	<div class="topbar-left">
		<Button href="/admin" tooltip="Back to all posts" icon transparent size="0">
			<svg
				viewBox="0 0 24 24"
				fill="none"
				stroke="currentColor"
				stroke-width="2"
				width="18"
				height="18">
				<line x1="19" y1="12" x2="5" y2="12" />
				<polyline points="12 19 5 12 12 5" />
			</svg>
		</Button>
		<div class="topbar-title">
			<span class="topbar-title-text">
				{title || (mode === 'new' ? 'New post' : 'Untitled post')}
			</span>
			{#if hasChanges && mode === 'edit'}
				<span class="unsaved" title="Unsaved changes">●</span>
			{:else if mode === 'new'}
				<span class="unsaved new-badge">draft</span>
			{/if}
		</div>
	</div>
	<div class="topbar-actions">
		{#if previewHref}
			<Button
				href={previewHref}
				target="_blank"
				tooltip="Open the post in a new tab"
				transparent>
				<svg
					viewBox="0 0 24 24"
					fill="none"
					stroke="currentColor"
					stroke-width="2"
					width="16"
					height="16">
					<path d="M18 13v6a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2V8a2 2 0 0 1 2-2h6" />
					<polyline points="15 3 21 3 21 9" />
					<line x1="10" y1="14" x2="21" y2="3" />
				</svg>
				Preview
			</Button>
		{/if}
		<Button
			icon
			transparent
			size="0"
			onclick={() => (settingsOpen = true)}
			tooltip="Post settings">
			<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2">
				<circle cx="12" cy="12" r="3" />
				<path
					d="M19.4 15a1.65 1.65 0 0 0 .33 1.82l.06.06a2 2 0 1 1-2.83 2.83l-.06-.06a1.65 1.65 0 0 0-1.82-.33 1.65 1.65 0 0 0-1 1.51V21a2 2 0 1 1-4 0v-.09A1.65 1.65 0 0 0 9 19.4a1.65 1.65 0 0 0-1.82.33l-.06.06a2 2 0 1 1-2.83-2.83l.06-.06a1.65 1.65 0 0 0 .33-1.82 1.65 1.65 0 0 0-1.51-1H3a2 2 0 1 1 0-4h.09A1.65 1.65 0 0 0 4.6 9a1.65 1.65 0 0 0-.33-1.82l-.06-.06a2 2 0 1 1 2.83-2.83l.06.06a1.65 1.65 0 0 0 1.82.33H9a1.65 1.65 0 0 0 1-1.51V3a2 2 0 1 1 4 0v.09a1.65 1.65 0 0 0 1 1.51 1.65 1.65 0 0 0 1.82-.33l.06-.06a2 2 0 1 1 2.83 2.83l-.06.06a1.65 1.65 0 0 0-.33 1.82V9c.18.41.5.74.91.91l.09.03a2 2 0 0 1 0 4l-.09.03a1.65 1.65 0 0 0-1 1.03z" />
			</svg>
		</Button>
		<Button onclick={handleSave} disabled={mode === 'edit' && !hasChanges}>
			{#snippet children({ isLoading })}
				{isLoading ? savingLabel : saveLabel}
			{/snippet}
		</Button>
	</div>
</header>

{#if error}
	<div class="error-banner">{error}</div>
{/if}

<article class="edit-canvas">
	<TitleEditor
		bind:this={titleEditor}
		bind:value={title}
		placeholder="Enter post title…"
		onEnter={focusBody} />

	<PillsBar bind:status bind:publishedAt bind:tags {tagSuggestions} />

	<FeaturedImagePicker
		image={featuredImage}
		focalX={coverFocalX}
		focalY={coverFocalY}
		onChange={(img) => {
			featuredImage = img;
			// Reset focal when the underlying image changes.
			coverFocalX = 50;
			coverFocalY = 50;
		}}
		onFocalChange={(x, y) => {
			coverFocalX = x;
			coverFocalY = y;
		}} />

	<BodyEditor
		bind:this={bodyEditor}
		content={initialContent}
		{initialContentHtml}
		onUpdate={handleBodyUpdate}
		onAiAction={handleAiAction} />
</article>

<PostSettingsModal
	bind:open={settingsOpen}
	bind:slug
	bind:summary
	bind:teaser
	canDelete={mode === 'edit'}
	archived={status === 'archived'}
	{deleting}
	onDelete={handleDelete} />

<DraftGenerator bind:open={generatorOpen} type="blog" onGenerate={handleGenerated} />

<style>
	.edit-topbar {
		position: sticky;
		top: 0;
		/* Stay below the delightstack Modal (backdrop at --layer-modal) so its
		   backdrop covers the topbar when it opens. */
		z-index: 3;
		display: flex;
		align-items: center;
		justify-content: space-between;
		gap: var(--space-2);
		padding: var(--space-2) var(--space-3);
		background: color-mix(in oklch, var(--color-bg) 92%, transparent);
		backdrop-filter: blur(10px);
		border-bottom: 1px solid var(--color-border);
	}

	.topbar-left {
		display: flex;
		align-items: center;
		gap: var(--space-2);
		min-width: 0;
		flex: 1;
	}

	.topbar-title {
		display: flex;
		align-items: center;
		gap: var(--space-2);
		min-width: 0;
	}

	.topbar-title-text {
		font-size: var(--text-lg);
		font-weight: 600;
		color: var(--color-text);
		overflow: hidden;
		text-overflow: ellipsis;
		white-space: nowrap;
	}

	.unsaved {
		color: var(--color-action);
		font-size: var(--text-xs);
		line-height: 1;
	}
	.new-badge {
		padding: 2px var(--space-2);
		border-radius: var(--radius-full);
		background: color-mix(in oklch, var(--color-action) 14%, transparent);
		text-transform: uppercase;
		letter-spacing: 0.06em;
		font-weight: 600;
	}

	.topbar-actions {
		display: flex;
		align-items: center;
		gap: var(--space-2);
		flex-shrink: 0;
	}

	.error-banner {
		max-width: var(--prose-wide);
		margin: var(--space-2) auto 0;
		padding: var(--space-2) var(--space-3);
		background: color-mix(in oklch, var(--color-error) 12%, transparent);
		border: 1px solid var(--color-error);
		border-radius: var(--radius-md);
		color: var(--color-error);
		font-size: var(--text-sm);
	}

	.edit-canvas {
		max-width: var(--prose-wide);
		margin: 0 auto;
		padding: var(--space-8) var(--space-3) var(--space-10);
	}

	@media (min-width: 768px) {
		.edit-canvas {
			padding: var(--space-9) var(--space-7) var(--space-10);
		}
	}
</style>
