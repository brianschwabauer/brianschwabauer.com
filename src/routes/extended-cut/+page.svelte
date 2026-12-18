<script lang="ts">
	import StoryPage from '#lib/components/about/StoryPage.svelte';
	import Seo from '#lib/components/Seo.svelte';

	let { data } = $props();
</script>

<Seo
	title="The Extended Cut — Brian Schwabauer"
	description="Every scene from twenty years of making things on screens: the short films, music videos, Flash games, websites and products, with nothing left on the cutting room floor."
	og_description="The long version. Every film, every behind-the-scenes still, every deleted scene, back in." />

<svelte:head>
	<link rel="alternate" type="text/markdown" href="/extended-cut.md" />
</svelte:head>

<StoryPage isMobile={data.isMobile} starField={data.starField} extended />
