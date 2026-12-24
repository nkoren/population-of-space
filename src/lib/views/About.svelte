<script lang="ts">
  import type { Dataset } from '$lib/data/types';
  import { orbital } from '$lib/data/time';
  import { fmtDate, fmtInt } from '$lib/format';
  import { router } from '$lib/router.svelte';
  import Backdrop from '$lib/viz/Backdrop.svelte';
  let { ds }: { ds: Dataset } = $props();
  const nations = $derived(new Set(ds.stays.map((s) => s.person.nationality[0])).size);
  const hops = $derived(ds.personStats.filter((p) => p.flights > 0 && !p.stays.some(orbital)).length);
  const PHOTO = { id: 'about', path: 'photos/mmu-1984', credit: 'NASA · S84-27031 · Bruce McCandless flying untethered, February 1984', pos: 'center' };
</script>

<Backdrop photos={[PHOTO]} current="about" dim credited={false} />

<div class="container page">
  <h1>About</h1>
  <dl>
    <div><dt>flights</dt><dd>{fmtInt(ds.flights.length)}</dd></div>
    <div><dt>people</dt><dd>{fmtInt(ds.people.length)}</dd></div>
    <div><dt>nations</dt><dd>{nations}</dd></div>
    <div><dt>complete through</dt><dd>{fmtDate(new Date(ds.dataEnd))}</dd></div>
  </dl>
  <div class="prose">
    <p>
      <strong>The Population of Space</strong> is a long-running personal project to track and visualise the human presence beyond Earth. It began as a spreadsheet; this site is the same idea made explorable. The aim is to help people think about space in a more holistic way: not as a series of headline missions, but as a small, persistent, slowly changing population.
    </p>

    <h2>What is counted</h2>
    <p>
      Every crewed spaceflight since Vostok 1, and every person who has been aboard one. A person is “in space” from the launch of the vehicle that carried them up to the landing of the vehicle that brought them down, which may be a different one (crew rotations on Salyut, Mir, the ISS and Tiangong). Space begins at the 100 km Kármán line: suborbital flights that crossed it (New Shepard, SpaceShipOne, two X-15 flights) are included; flights that peaked below it, such as Virgin Galactic’s and the aborted Soyuz MS-10, are not counted.
    </p>
    <p>
      Totals of people leave out suborbital flights unless “Suborbital flights” is ticked: {fmtInt(hops)} of the {fmtInt(ds.people.length)} people above have never been to orbit, and together they have spent less than a day in space. Totals of time include them.
    </p>

    <h2>How the numbers are computed</h2>
    <ul>
      <li><strong>Population of space</strong> at yearly or monthly resolution is the average headcount over that period: total person-days divided by the days in the period. At “Event” resolution it is the exact count after each launch and landing.</li>
      <li><strong>Person-days</strong> are days of human presence accumulated in the period, so a six-person crew for 30 days is 180 person-days.</li>
      <li><strong>Breakdowns</strong> attribute each stay to a single category: a person’s primary nationality, their sex as recorded, their age at the start of the stay, and the destination, launch nation and sector of the flight that took them up.</li>
      <li><strong>Nationality</strong> follows the dataset’s assignments. Soviet-era cosmonauts are attributed to modern successor states (Russia, Ukraine, Kazakhstan…). People with multiple citizenships are counted under the first one listed. The nine nations with the most time in space each have a colour, which stays the same in every chart; the rest are drawn as “Other nations” and named wherever there is room.</li>
    </ul>

    <h2>Caveats</h2>
    <ul>
      <li>Birth dates are missing for some commercial suborbital passengers, so they appear as “Unknown age”. Where only a birth year or month is published, ages are counted from the middle of it.</li>
      <li>Launch and landing times are in UTC and are only as precise as the sources; a few early flights are recorded to the minute rather than the second.</li>
      <li>Destination is a property of the flight, not the moment: an Apollo lunar crew is “Moon” from launch to splashdown. Flights that set out for a station but failed to dock are counted as free-flying.</li>
      <li>On the globe, each orbit round the Earth has its real tilt to the equator, and suborbital flights rise from their launch sites. Everything else about the orbits is schematic: how far out they are, where they cross the equator, and the paths round the Moon. Most Space Shuttle flights recorded at 28.5° rest on NASA’s account of the usual orbit from Florida, not on a figure for each flight.</li>
    </ul>

    <h2>Sources</h2>
    <p>
      Flight and crew data are compiled primarily from <a href="https://en.wikipedia.org/" target="_blank" rel="noopener">Wikipedia</a> mission articles, which are linked from the tables of <a href={router.href('explore', { view: 'missions', table: '1', sub: '1' })}>missions</a> and <a href={router.href('explore', { view: 'people', table: '1', sub: '1' })}>people</a> in the explorer. The tilt of each orbit comes from NASA mission pages, <a href="https://en.wikipedia.org/" target="_blank" rel="noopener">Wikipedia</a> and <a href="https://spacefacts.de/" target="_blank" rel="noopener">Spacefacts</a>.
    </p>
    <p>
      Most photographs are from the NASA Image and Video Library (public domain) and the China Manned Space Engineering Office via Wikimedia Commons (CC BY 4.0). Every image is credited on the page it appears on. The maps are drawn from Natural Earth (public domain). Behind this page: {PHOTO.credit}.
    </p>

    <h2>Contact</h2>
    <p>
      Corrections, questions and suggestions are welcome at <a href="mailto:hello@populationofspace.com">hello@populationofspace.com</a>.
    </p>
  </div>
</div>

<style>
  .page {
    position: relative;
    z-index: 1;
    padding-top: 40px;
    padding-bottom: 90px;
  }
  h1 {
    font-size: clamp(2.8rem, 6vw, 5rem);
    line-height: 1;
  }
  dl {
    display: flex;
    flex-wrap: wrap;
    gap: 10px 44px;
    margin: 0 0 34px;
  }
  dl div {
    display: flex;
    flex-direction: column-reverse;
  }
  dt {
    font-size: 0.88rem;
    color: var(--ink-2);
  }
  dd {
    margin: 0;
    font-family: var(--font-display);
    font-size: 2.5rem;
    line-height: 1.1;
  }
  .prose {
    max-width: 720px;
    color: rgba(242, 244, 248, 0.86);
  }
  .prose h2 {
    font-size: 1.7rem;
    margin-top: 1.5em;
    color: var(--ink);
  }
  .prose ul {
    padding-left: 1.2em;
  }
  .prose li {
    margin-bottom: 0.6em;
  }
</style>
