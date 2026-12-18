<script lang="ts">
	import StoryPage from '#lib/components/about/StoryPage.svelte';
	import Seo from '#lib/components/Seo.svelte';
	import { SITE_URL, SITE_NAME, AUTHOR_NAME, SAME_AS, absoluteUrl } from '#lib/seo.ts';

	// Structured data for the home page. A @graph of two nodes rather than two
	// separate blocks so the WebSite can point at the Person as its publisher
	// via @id — that link is what lets Google treat the site and the person as
	// one entity (and it's the part AI crawlers actually read).
	const homeJsonLd = {
		'@context': 'https://schema.org',
		'@graph': [
			{
				'@type': 'Person',
				'@id': `${SITE_URL}/#person`,
				name: AUTHOR_NAME,
				url: SITE_URL,
				image: absoluteUrl('/profile_picture2.webp'),
				description:
					'Two decades of making things on screens — short films, music videos, motion graphics, Flash games, websites, and products.',
				sameAs: SAME_AS,
			},
			{
				'@type': 'WebSite',
				'@id': `${SITE_URL}/#website`,
				url: SITE_URL,
				name: SITE_NAME,
				publisher: { '@id': `${SITE_URL}/#person` },
				inLanguage: 'en-US',
			},
		],
	};

	let { data } = $props();
</script>

<Seo
	title="Brian Schwabauer — Delivering Delight"
	description="Two decades of making things on screens — short films, music videos, motion graphics, weird Flash games, websites, products, and the platform I'm building now."
	og_description="For as long as I can remember, I've loved to make things — short films, Flash games, websites, products. I live to create. I work to delight."
	json_ld={homeJsonLd} />

<svelte:head>
	<link rel="alternate" type="text/markdown" href="/index.md" />
</svelte:head>

<StoryPage isMobile={data.isMobile} starField={data.starField} />
