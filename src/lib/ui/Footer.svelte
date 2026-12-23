<script lang="ts">
  import { router } from '$lib/router.svelte';
  import { STORIES } from '$lib/stories';
</script>

<footer>
  <div class="container">
    <p><a class="name" href={router.href('home')}>The Population <em>of</em> Space</a> A data explorer for the human presence beyond Earth.</p>
    <nav aria-label="Site">
      <a href={router.href('explore')}>Explorer</a>
      {#each STORIES as s (s.id)}<a href={router.href(s.route)}>{s.title}</a>{/each}
      <a href={router.href('about')}>Methodology and sources</a>
    </nav>
  </div>
</footer>

<style>
  footer {
    position: relative;
    z-index: 2;
    border-top: 1px solid var(--line);
    padding: 30px 0 34px;
    background: #06080f;
    font-size: 0.86rem;
    color: var(--ink-2);
  }
  .container {
    display: flex;
    flex-wrap: wrap;
    align-items: baseline;
    gap: 14px 40px;
    justify-content: space-between;
  }
  p {
    margin: 0;
  }
  .name {
    margin-right: 10px;
    font-family: var(--font-display);
    font-size: 1.25rem;
    color: var(--ink);
  }
  .name em {
    opacity: 0.7;
  }
  nav {
    display: flex;
    flex-wrap: wrap;
    gap: 8px 22px;
  }
  nav a {
    color: var(--ink-2);
  }
  nav a:hover,
  .name:hover {
    color: var(--gold);
  }
</style>
