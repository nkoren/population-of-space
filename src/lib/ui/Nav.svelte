<script lang="ts">
  import { router, type Route } from '$lib/router.svelte';
  const links: { route: Route; label: string }[] = [
    { route: 'explore', label: 'Explorer' },
    { route: 'women-in-space', label: 'Women' },
    { route: 'nations-in-space', label: 'Nations' },
    { route: 'generations-in-space', label: 'Generations' },
    { route: 'about', label: 'About' },
  ];
</script>

<header>
  <div class="container bar">
    <a class="brand" href={router.href('home')}>
      <svg width="26" height="26" viewBox="0 0 100 100" aria-hidden="true">
        <circle cx="50" cy="50" r="27" fill="#6ea8fe" />
        <ellipse cx="50" cy="50" rx="46" ry="12" fill="none" stroke="#f0c674" stroke-width="5" transform="rotate(-20 50 50)" />
      </svg>
      <span class="name">The Population <em>of</em> Space</span>
      <span class="visually-hidden">Home</span>
    </a>
    <nav aria-label="Pages">
      {#each links as l (l.route)}
        <a href={router.href(l.route)} class:active={router.route === l.route} aria-current={router.route === l.route ? 'page' : undefined}>{l.label}</a>
      {/each}
    </nav>
  </div>
</header>

<style>
  header {
    position: absolute;
    top: 0;
    left: 0;
    right: 0;
    z-index: 10;
    background: linear-gradient(180deg, rgba(6, 8, 15, 0.55), rgba(6, 8, 15, 0));
  }
  .bar {
    display: flex;
    align-items: center;
    justify-content: space-between;
    height: 72px;
  }
  .brand {
    display: flex;
    align-items: center;
    gap: 12px;
    color: var(--ink);
    font-family: var(--font-display);
    font-size: 1.3rem;
  }
  .brand em {
    font-style: italic;
    opacity: 0.7;
  }
  nav {
    display: flex;
    gap: 4px;
  }
  nav a {
    height: 36px;
    display: inline-flex;
    align-items: center;
    padding: 0 14px;
    border-radius: 9px;
    font-weight: 500;
    font-size: 0.92rem;
    color: var(--ink-2);
  }
  nav a:hover {
    color: #fff;
    background: rgba(255, 255, 255, 0.08);
  }
  nav a.active {
    color: #fff;
    background: rgba(255, 255, 255, 0.12);
  }
  @media (max-width: 700px) {
    .bar {
      height: 60px;
      gap: 6px;
    }
    .name {
      display: none;
    }
    nav {
      gap: 0;
      min-width: 0;
      overflow-x: auto;
      scrollbar-width: none;
    }
    nav a {
      flex: none;
      padding: 0 9px;
      font-size: 0.86rem;
    }
  }
  @media (max-width: 400px) {
    nav a {
      padding: 0 7px;
      font-size: 0.8rem;
    }
  }
  @media (max-width: 389px) {
    nav a {
      padding: 0 5px;
      font-size: 0.74rem;
    }
  }
  @media (max-width: 359px) {
    nav a {
      padding: 0 3px;
      font-size: 0.7rem;
    }
  }
</style>
