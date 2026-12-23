<script lang="ts">
  import { router } from '$lib/router.svelte';
  import { loadDataset } from '$lib/data/load';
  import Nav from '$lib/ui/Nav.svelte';
  import Footer from '$lib/ui/Footer.svelte';
  import { STORIES } from '$lib/stories';
  import type { Component } from 'svelte';
  import type { Dataset } from '$lib/data/types';
  import type { Route } from '$lib/router.svelte';

  // Each view is its own chunk, fetched alongside the dataset; the rest follow once idle so
  // later navigation is instant.
  type View = Component<{ ds: Dataset }>;
  const VIEWS: Record<Route, () => Promise<{ default: View }>> = {
    home: () => import('$lib/views/Home.svelte'),
    explore: () => import('$lib/views/Explorer.svelte'),
    about: () => import('$lib/views/About.svelte'),
    'women-in-space': () => import('$lib/views/stories/WomenInSpace.svelte'),
    'nations-in-space': () => import('$lib/views/stories/NationsInSpace.svelte'),
    'generations-in-space': () => import('$lib/views/stories/GenerationsInSpace.svelte'),
  };
  let views = $state.raw<Partial<Record<Route, View>>>({});
  let viewError = $state(false);
  async function load(r: Route) {
    if (views[r]) return;
    const m = await VIEWS[r]();
    views = { ...views, [r]: m.default };
  }
  $effect(() => {
    viewError = false;
    load(router.route).catch(() => (viewError = true));
  });
  const View = $derived(views[router.route]);
  const TITLES: Partial<Record<Route, string>> = {
    explore: 'Explorer',
    about: 'About',
    ...Object.fromEntries(STORIES.map((s) => [s.route, s.title])),
  };

  const data = loadDataset();
  data
    .then(() => setTimeout(() => (Object.keys(VIEWS) as Route[]).forEach((r) => load(r).catch(() => {})), 2500))
    .catch(() => {});
</script>

<svelte:window onclick={router.onclick} />
<svelte:head>
  <title>{TITLES[router.route] ? `${TITLES[router.route]} · ` : ''}The Population of Space</title>
</svelte:head>

<div class="app">
  <Nav />
  <main class:offset={router.route !== 'home' && router.route !== 'explore'}>
    {#snippet loading()}
      <div class="loading container">
        <div class="orbit" aria-hidden="true"><span></span></div>
        <p class="muted">Loading six decades of spaceflight…</p>
      </div>
    {/snippet}
    {#await data}
      {@render loading()}
    {:then ds}
      {#if View}
        {#key router.visit}<View {ds} />{/key}
      {:else if viewError}
        <div class="container loading"><p>Could not load this page. <a href={location.href} target="_self" onclick={() => location.reload()}>Try again</a></p></div>
      {:else}
        {@render loading()}
      {/if}
    {:catch err}
      <div class="container"><p>Could not load the dataset: {err.message}</p></div>
    {/await}
  </main>
  <Footer />
</div>

<style>
  .app {
    min-height: 100vh;
    display: flex;
    flex-direction: column;
  }
  main {
    flex: 1;
  }
  main.offset {
    padding-top: 72px;
  }
  .loading {
    padding: 160px 20px 80px;
    text-align: center;
  }
  .orbit {
    position: relative;
    width: 64px;
    height: 64px;
    margin: 0 auto 16px;
    border: 1px solid var(--line);
    border-radius: 50%;
  }
  .orbit::before {
    content: '';
    position: absolute;
    inset: 22px;
    border-radius: 50%;
    background: var(--accent);
  }
  .orbit span {
    position: absolute;
    top: -4px;
    left: 50%;
    width: 8px;
    height: 8px;
    margin-left: -4px;
    border-radius: 50%;
    background: var(--gold);
    transform-origin: 4px 36px;
    animation: spin 1.6s linear infinite;
  }
  @keyframes spin {
    to {
      transform: rotate(360deg);
    }
  }
</style>
