// How fast the timelines play. One choice for the whole site, so it carries over from page to page.
export const SPEEDS = [
  { rate: 1 / 8, label: '⅛×', name: 'One eighth speed' },
  { rate: 1 / 4, label: '¼×', name: 'Quarter speed' },
  { rate: 1 / 2, label: '½×', name: 'Half speed' },
  { rate: 1, label: '1×', name: 'Full speed' },
  { rate: 2, label: '2×', name: 'Double speed' },
  { rate: 4, label: '4×', name: 'Four times the speed' },
];
/** At 1×, in years per second. */
export const PLAY = 1.4;
/** The most any timeline plays at, in years per second. */
export const FASTEST = PLAY * Math.max(...SPEEDS.map((s) => s.rate));

export const speed = $state({ rate: 1 / 2 });
