<script lang="ts">
  /**
   * A frosted-glass globe with everyone in space round it at one instant, coloured by the lens.
   *
   * Every person is drawn on their own. Orbits are tilted at the flight's real inclination and
   * suborbital flights rise and fall at the place they set off from; distances are not to scale.
   * What is on the far side shows through the glass, blurred. When the date runs, a dot smears along
   * its orbit as it would in a hand-drawn film: into an ellipse, a longer arc and, at speed, a ring.
   *
   * There are four canvases. From the back: the far side as it looks past the edge of the glass, with
   * the glass on top of it; far land and far people, which the browser blurs and cuts to the glass;
   * and the near side. They only run while on screen, and stand still for readers who prefer reduced
   * motion. Drag to turn everything.
   */
  import { NATION_COLORS } from '$lib/data/dimensions';
  import type { Lens } from '$lib/data/lens';
  import { YEAR, aboardAt, still, whereAt } from '$lib/data/time';
  import type { Dataset, Destination, LaunchSite, Stay } from '$lib/data/types';
  import { FONT, density, label, prepare, rgba } from './canvas';
  import { drawFlag, loadFlags } from './flags';
  import { EARTH, MOON, glass, type Glass } from './glass';
  import { homeOf, land } from './land';
  import { TAU, at, axis, coast, hop, orbit, profile, smooth, sweep, swing, type Loop, type V3 } from './orbits';
  import { TOP, ease } from './run';
  import { FASTEST } from './speed.svelte';

  interface Props {
    ds: Dataset;
    /** Everyone who may be shown. Those in space at `t` are. */
    stays: Stay[];
    t: number;
    lens: Lens;
    /** People as flags, tied to their home country. */
    flags?: boolean;
    /** Nations that have sent someone so far; their land is lit. */
    flown?: Set<string> | null;
    /** Turn to this nation instead of spinning. */
    face?: string | null;
    /** Category to bring forward. */
    highlight?: string | null;
    /** Keep the globe centred on narrow screens, where it otherwise leaves room for a readout. */
    centred?: boolean;
    /** Radius as a share of the box. */
    size?: number;
  }
  let { ds, stays, t, lens, flags = false, flown = null, face = null, highlight = null, centred = false, size = 1 }: Props = $props();

  const RAD = Math.PI / 180;
  const clamp = (v: number, a: number, b: number) => Math.max(a, Math.min(b, v));

  let under: HTMLCanvasElement;
  let mist: HTMLCanvasElement;
  let ghosts: HTMLCanvasElement;
  let over: HTMLCanvasElement;
  let w = $state(0);
  let h = $state(0);
  const R = $derived(Math.min(w / 3.3, h / 3.15) * size);
  // Beside the readout on narrow screens, centred otherwise.
  const cx = $derived(w < 600 && !centred ? w - R * 1.5 - 14 : w / 2);
  const cy = $derived(h / 2);
  /** The Moon's place, off to one side, in globe radii, with room for the crew that goes round it. */
  const moonX = $derived(Math.min((w - cx) / (R || 1) - (flags ? 0.52 : 0.42), 1.95));
  const [moonY, moonR] = [1.12, 0.17];
  let mooned = $state(false);
  const disc = (x: number, y: number, r: number) => `M${x - r} ${y}a${r} ${r} 0 1 0 ${2 * r} 0a${r} ${r} 0 1 0 ${-2 * r} 0Z`;
  /** The part of the stage behind glass, with a margin for the blur to draw on. Blurring only this much keeps it cheap. */
  const pane = $derived.by(() => {
    const m = R * 0.07;
    const [x, y] = [Math.floor(cx - R - m), Math.floor(cy - R * (mooned ? moonY + moonR : 1) - m)];
    return { x, y, w: Math.ceil(cx + R * (mooned ? Math.max(1, moonX + moonR) : 1) + m) - x, h: Math.ceil(cy + R + m) - y };
  });
  const cut = $derived(`path('${disc(cx - pane.x, cy - pane.y, R)}${mooned ? disc(cx - pane.x + moonX * R, cy - pane.y - moonY * R, moonR * R) : ''}')`);

  // ---- who is where
  // The tilt of each orbit comes from the data. How far out it is and where it crosses the equator are
  // schematic: it crosses close to the middle of the picture, where its slope looks like what it is.
  // A station that isn't listed here is given a place of its own.
  const PLACES: Record<string, { label: string; r: number; node: number }> = {
    iss: { label: 'ISS', r: 1.4, node: 0.3 },
    tiangong: { label: 'Tiangong', r: 1.5, node: 2.84 },
    skylab: { label: 'Skylab', r: 1.44, node: 0.3 },
    // Each of these leans the other way from the one before it, so that a run shows one giving way to the next.
    'salyut-1': { label: 'Salyut 1', r: 1.36, node: 2.84 },
    'salyut-3': { label: 'Salyut 3', r: 1.42, node: 2.7 },
    'salyut-4': { label: 'Salyut 4', r: 1.38, node: 0.44 },
    'salyut-5': { label: 'Salyut 5', r: 1.44, node: 2.98 },
    'salyut-6': { label: 'Salyut 6', r: 1.4, node: 0.16 },
    'salyut-7': { label: 'Salyut 7', r: 1.46, node: 0.4 },
    mir: { label: 'Mir', r: 1.4, node: 2.84 },
  };
  /** How far out a craft on its own flies, and how high a suborbital flight goes. */
  const [LOW, HOP] = [1.3, 0.3];
  /** The least time any flight is on show, and what a suborbital one takes to go up and down as the date passes it. In seconds. */
  const [BRIEF, LEAP] = [0.24, 0.75];
  interface Rider {
    stay: Stay;
    /** Place in the cluster at rest, in dots, and in the band of rings at speed. Both glide when the crew changes. */
    seat: [number, number];
    lane: number;
    toSeat: [number, number];
    toLane: number;
    /** How far behind the first of the crew they follow, as an angle: on a hop at rest, and at speed. */
    lag: number;
    toLag: number;
    trail: number;
    /** 0 to 1 and back as they come and go. */
    size: number;
    here: boolean;
    /** The frame they were last aboard in, and the earliest they may leave the picture. */
    seen: number;
    until: number;
  }
  interface Craft {
    key: string;
    label: string;
    kind: 'orbit' | 'moon' | 'hop';
    station: boolean;
    r: number;
    inc: number;
    node: number;
    site?: LaunchSite;
    /** How far round their loop its people are. */
    a: number;
    /** While the date slows down: where they will rest if left alone, how far from the best place that is, and the speed it began at. */
    landing: { at: number; shift: number; from: number } | null;
    riders: Map<Stay, Rider>;
    count: number;
    /** Between lanes, in pixels. */
    gap: number;
    alpha: number;
    /** 0 to 1 as its name moves from the crew to the foot of the orbit, where it can be read while they go round. */
    sign: number;
    lens: Lens;
  }
  const crafts = new Map<string, Craft>();

  // ---- the view: how far the Earth has turned, how far the reader has turned everything, and the tilt
  let clock = 0;
  let spin = 0.6;
  let cam = 0;
  let tilt = 20 * RAD;
  let [ct, st] = [Math.cos(tilt), Math.sin(tilt)];
  const lean = ([x, y, z]: V3): V3 => [x, y * ct - z * st, y * st + z * ct];
  const onGround = (lon: number, lat: number): V3 => {
    const a = lon + spin + cam;
    return lean([Math.cos(lat) * Math.sin(a), Math.sin(lat), Math.cos(lat) * Math.cos(a)]);
  };
  function loopOf(c: Craft): Loop {
    if (c.site) return hop(onGround(c.site.lon * RAD, c.site.lat * RAD), HOP, HOP * 0.4);
    const l = orbit(c.r, c.inc, c.node + cam);
    const o: V3 = c.kind === 'moon' ? [moonX, moonY, 0] : [0, 0, 0];
    return { o, u: lean(l.u), v: lean(l.v) };
  }
  /** The date on show, when it last changed, and how fast it is running, in years per second. */
  let shown = 0;
  let changed = -1;
  let speed = 0;
  /** The most it has done lately, and whether it is now on its way down from that. */
  let crest = 0;
  let slowing = false;
  /** Since when it has kept its speed while on its way down: then it isn't stopping, only playing slower. */
  let steady = 0;

  const wrap = (a: number) => Math.atan2(Math.sin(a), Math.cos(a));
  const restOf = (c: Craft) => (c.landing ? c.landing.at + c.landing.shift : c.a + coast(speed));
  /** Where on its loop a craft should come to rest: on the near side, clear of the others. */
  function nearSide(c: Craft): number {
    const l = loopOf(c);
    const others = [...crafts.values()].flatMap((o) => (o !== c && o.kind === 'orbit' && (o.count || !o.alpha) ? [at(loopOf(o), restOf(o))] : []));
    let best = 0;
    let top = -Infinity;
    for (let i = 0; i < 48; i++) {
      const a = (i / 48) * TAU;
      const p = at(l, a);
      const gap = Math.min(0.7, ...others.map((q) => Math.hypot(p[0] - q[0], p[1] - q[1])));
      // Moving into view rather than out of it.
      const score = p[2] * 0.6 + gap * 2.4 + at(l, a + 0.5)[2] * 0.4;
      if (score > top) [top, best] = [score, a];
    }
    return best;
  }
  /** A node for a lone craft: near the middle of the picture, going up to the right or down, clear of the others. */
  function nodeFor(key: string, inc: number): number {
    let q = 7;
    for (let i = 0; i < key.length; i++) q = (q * 131 + key.charCodeAt(i) * 977) % 99991;
    const others = [...crafts.values()].filter((c) => c.kind === 'orbit').map((c) => axis(c.inc, c.node));
    let best = 0;
    let top = -Infinity;
    for (let i = 0; i < 12; i++) {
      const node = i % 2 ? Math.PI - 0.1 - i * 0.045 : 0.1 + i * 0.045;
      const n = axis(inc, node);
      const apart = Math.min(1, ...others.map((m) => Math.acos(clamp(n[0] * m[0] + n[1] * m[1] + n[2] * m[2], -1, 1))));
      const score = apart + (((q + i * 7) % 12) / 12) * 0.3;
      if (score > top) [top, best] = [score, node];
    }
    return best;
  }
  /** The station a person is at on a date, if they went to one: only stations have an orbit of their own in the data. */
  const stationOf = (s: Stay, on: number) => {
    const d = ds.destById.get(whereAt(s, on));
    return d?.inclination === undefined ? undefined : d;
  };
  function launch(key: string, s: Stay, station: Destination | undefined): Craft {
    const f = s.up;
    const place = PLACES[key];
    const inc = (f.inclination ?? station?.inclination ?? 0) * RAD;
    const kind = f.destination === 'moon' ? 'moon' : f.destination === 'suborbital' ? 'hop' : 'orbit';
    const c: Craft = {
      key,
      label: place?.label ?? station?.name ?? f.name,
      kind,
      station: !!station,
      r: kind === 'moon' ? 0.28 : (place?.r ?? (station ? 1.46 : LOW)),
      inc: kind === 'moon' ? 24 * RAD : inc,
      node: kind === 'moon' ? 0.9 : (place?.node ?? nodeFor(key, inc)),
      site: kind === 'hop' ? ds.siteById.get(f.launch_site!) : undefined,
      a: 0,
      landing: null,
      riders: new Map(),
      count: 0,
      gap: 0,
      alpha: 0,
      sign: 0,
      lens,
    };
    if (c.site) {
      // From the ground, unless the date was already here: then they are spread round the loop.
      c.a = speed ? 0 : TAU * 1.45;
      return c;
    }
    const rest = nearSide(c);
    c.a = rest - coast(speed);
    if (slowing) c.landing = { at: rest, shift: 0, from: Math.abs(speed) };
    return c;
  }
  /** Gives everyone aboard a place, by category. */
  function seat(c: Craft) {
    c.lens = lens;
    // The last category goes to the middle, where it is easiest to pick out.
    const crew = [...c.riders.values()].filter((r) => r.here).sort((a, b) => lens.rank(lens.key(b.stay)) - lens.rank(lens.key(a.stay)) || a.stay.start - b.stay.start);
    c.count = crew.length;
    crew.forEach((r, i) => {
      const d = crew.length === 1 || c.site ? 0 : (flags ? 1.95 : 1.75) * Math.sqrt(i + 0.35);
      r.toSeat = [d * Math.cos(i * 2.39996), d * Math.sin(i * 2.39996)];
      r.toLane = i - (crew.length - 1) / 2;
      // On a hop they follow one another round the loop.
      r.toLag = c.site ? (i / Math.max(6, crew.length)) * TAU : 0;
      r.trail = ((i * 0.618) % 1) * 0.34;
      if (!r.size) [r.seat, r.lane, r.lag] = [r.toSeat, r.toLane, r.toLag];
    });
  }
  let frames = 0;
  /** How long a flight stays in the picture at least: when the date runs, some are over between two frames. */
  const linger = (c: Craft) => (!speed ? 0 : slowing ? BRIEF : c.site ? LEAP : BRIEF + 0.5 * (1 - smooth(Math.abs(speed), 0.1, 1.2)));
  /** Brings in everyone who was in space at any time between two instants, and lets the others go. They are where they were at `now`. */
  function muster(from: number, to: number, now: number) {
    frames++;
    for (const s of stays) {
      if (s.start > to || (!s.ongoing && s.end <= from)) continue;
      const station = stationOf(s, now);
      const key = station?.id ?? s.up.id;
      let c = crafts.get(key);
      if (!c) crafts.set(key, (c = launch(key, s, station)));
      let r = c.riders.get(s);
      if (!r) c.riders.set(s, (r = { stay: s, seat: [0, 0], lane: 0, toSeat: [0, 0], toLane: 0, lag: 0, toLag: 0, trail: 0, size: 0, here: false, seen: 0, until: clock + linger(c) }));
      r.seen = frames;
    }
    for (const c of crafts.values()) {
      let moved = c.lens !== lens;
      for (const r of c.riders.values()) {
        const here = r.seen === frames || clock < r.until;
        if (here !== r.here) [r.here, moved] = [here, true];
      }
      if (moved) seat(c);
    }
  }

  // ---- one frame
  const dotSize = () => (flags ? clamp(R * 0.046, 6, 10) : clamp(R * 0.03, 3.4, 6));
  /** Room between the rings of one craft: they share a band, so more people means finer rings. */
  const gapFor = (c: Craft) => Math.min(dotSize() * 1.5, (R * (c.site ? HOP * 0.5 : c.kind === 'moon' ? 0.1 : 0.23)) / Math.max(1, c.count - 1));
  function step(dt: number) {
    clock += dt;
    const now = t;
    const rate = dt ? (now - shown) / YEAR / dt : 0;
    const leap = Math.abs(rate) > FASTEST * 2;
    // One leap is a cut, and nothing smears. One after another, they are the reader's hand on the timeline.
    const drive = leap && clock - changed > 0.1 ? 0 : clamp(rate, -TOP, TOP);
    if (now !== shown) changed = clock;
    const before = Math.abs(speed);
    speed += (drive - speed) * (1 - Math.exp(-dt / (Math.abs(drive) < before ? 0.09 : 0.05)));
    if (Math.abs(speed) < 1e-3) speed = 0;
    const pace = Math.abs(speed);
    if (pace > before * 1.01) [slowing, crest] = [false, slowing ? pace : Math.max(crest, pace)];
    else if (!slowing && pace < crest * 0.97) {
      slowing = true;
      // What the date has passed should be gone by the time it stops.
      for (const c of crafts.values()) for (const r of c.riders.values()) r.until = Math.min(r.until, clock + BRIEF);
    }
    if (!slowing || Math.abs(drive) < pace * 0.99) steady = clock;
    else if (clock - steady > 0.15) [slowing, crest] = [false, pace];
    if (!pace) [slowing, crest] = [false, 0];
    // A leap, unlike a run, says nothing about who was up in between.
    muster(leap ? now : Math.min(shown, now), leap ? now : Math.max(shown, now), now);
    shown = now;
    aim(dt);
    const quick = pace > 0.03;
    const glide = 1 - Math.exp(-dt / 0.12);
    for (const [key, c] of crafts) {
      const idle = (c.site ? TAU / 7 : c.kind === 'moon' ? 0.3 : 0.2 / c.r) * dt;
      if (c.site) {
        // Whichever way the date runs, they go up first.
        c.a += idle + (quick ? Math.max(Math.abs(swing(speed)), TAU / LEAP) * dt : 0);
      } else if (!slowing) {
        c.landing = null;
        c.a += idle + swing(speed) * dt;
      } else {
        // The way that is left is steered a little, so that people come to rest where the reader can see them.
        if (!c.landing) {
          const at = c.a + coast(speed);
          let shift = wrap(nearSide(c) - at);
          const way = Math.sign(speed);
          if ((coast(speed) + shift) * way < 0.6 * coast(pace)) shift += way * TAU;
          c.landing = { at, shift, from: pace };
        }
        c.landing.at += idle;
        c.a = c.landing.at + c.landing.shift * ease(1 - Math.min(1, pace / c.landing.from)) - coast(speed);
      }
      c.alpha += ((c.count ? 1 : 0) - c.alpha) * (1 - Math.exp(-dt / 0.16));
      c.sign += ((pace > 0.09 ? 1 : 0) - c.sign) * (1 - Math.exp(-dt / (pace > 0.09 ? 0.25 : 0.1)));
      c.gap = c.gap ? c.gap + (gapFor(c) - c.gap) * glide : gapFor(c);
      for (const [s, r] of c.riders) {
        r.size = clamp(r.size + (r.here ? dt / (quick ? 0.07 : 0.3) : -dt / (quick ? 0.14 : 0.3)), 0, 1);
        if (!r.here && !r.size) c.riders.delete(s);
        r.seat = [r.seat[0] + (r.toSeat[0] - r.seat[0]) * glide, r.seat[1] + (r.toSeat[1] - r.seat[1]) * glide];
        r.lane += (r.toLane - r.lane) * glide;
        r.lag += (r.toLag - r.lag) * glide;
      }
      if (!c.riders.size && c.alpha < 0.02) crafts.delete(key);
    }
    const lunar = [...crafts.values()].some((c) => c.kind === 'moon' && c.count);
    moonAlpha += ((lunar ? 1 : 0) - moonAlpha) * (1 - Math.exp(-dt / (lunar ? 0.12 : 0.5)));
    if (moonAlpha > 0.02 !== mooned) mooned = moonAlpha > 0.02;
  }
  let moonAlpha = 0;
  function aim(dt: number) {
    // A flight that goes up and down is best seen from the side; a nation, face on.
    const up = !speed || slowing ? [...crafts.values()].find((c) => c.site && [...c.riders.values()].some((r) => r.seen === frames))?.site : undefined;
    const home = face ? homeOf(face) : undefined;
    const goal = up ? { lon: up.lon, lat: up.lat, off: 62 } : home ? { lon: home[0], lat: home[1], off: 0 } : null;
    if (goal && !turning) {
      // The short way round to its longitude, as the reader sees it.
      const lies = wrap(goal.lon * RAD + spin + cam);
      spin += wrap((lies < 0 ? -1 : 1) * goal.off * RAD - lies) * (1 - Math.exp(-dt * 2.4));
    } else if (!turning) spin += dt * 0.05;
    const lean = home && !up ? clamp(home[1] * 0.55 + 6, -6, 34) : 20;
    tilt += (lean * RAD - tilt) * (1 - Math.exp(-dt * 2));
    [ct, st] = [Math.cos(tilt), Math.sin(tilt)];
  }

  // ---- drawing
  const ground = land();
  const N = ground.lon.length;
  const [gx, gy, gz] = [new Float32Array(N), new Float32Array(N), new Float32Array(N)];
  for (let i = 0; i < N; i++) {
    gx[i] = Math.cos(ground.lat[i]) * Math.sin(ground.lon[i]);
    gy[i] = Math.sin(ground.lat[i]);
    gz[i] = Math.cos(ground.lat[i]) * Math.cos(ground.lon[i]);
  }
  /** Land in three brightness bands on the near side, from limb to centre, and one on the far side. */
  function drawLand(near: CanvasRenderingContext2D, far: CanvasRenderingContext2D, up: Set<string>) {
    const [r, x0, y0] = [R, cx, cy];
    const [cs, sn] = [Math.cos(spin + cam), Math.sin(spin + cam)];
    // What each nation's land looks like: its colour, how strong, how large its dots.
    const look = (code: string): [string, number, number] =>
      up.has(code) ? [NATION_COLORS[code] ? rgba(NATION_COLORS[code], 1).slice(5, -3) : '255,255,255', 1.35, 1.25] : flown?.has(code) ? ['240,198,116', 1, 1] : ['166,202,255', flown ? 0.42 : 1, 1];
    const looks = [...ground.codes, ''].map(look);
    const paths = new Map<number, Path2D>();
    const s0 = Math.max(0.8, r * 0.0098);
    for (let i = 0; i < N; i++) {
      const z0 = gz[i] * cs - gx[i] * sn;
      const z = gy[i] * st + z0 * ct;
      if (z < 0.03 && z > -0.03) continue;
      const code = ground.nation[i] < 0 ? looks.length - 1 : ground.nation[i];
      const key = code * 4 + (z < 0 ? 3 : z < 0.35 ? 0 : z < 0.7 ? 1 : 2);
      let p = paths.get(key);
      if (!p) paths.set(key, (p = new Path2D()));
      const s = z < 0 ? s0 * 1.5 : s0 * (0.5 + z * 0.6) * looks[code][2];
      p.rect(x0 + (gx[i] * cs + gz[i] * sn) * r - s, y0 - (gy[i] * ct - z0 * st) * r - s, 2 * s, 2 * s);
    }
    for (const [key, p] of paths) {
      const [color, strength] = looks[key >> 2];
      const ctx = (key & 3) === 3 ? far : near;
      ctx.fillStyle = `rgba(${color},${(key & 3) === 3 ? 0.36 * Math.max(0.8, strength) : Math.min(1, [0.34, 0.6, 0.84][key & 3] * strength)})`;
      ctx.fill(p);
    }
  }

  let art: { key: string; earth: Glass; moon: Glass } | undefined;
  const dimmed = new Map<string, string>();
  /** A category that is not the one picked out: its colour, sunk into the dark rather than see-through. */
  function dim(hex: string): string {
    let c = dimmed.get(hex);
    if (!c) dimmed.set(hex, (c = `rgb(${[1, 3, 5].map((i, k) => Math.round(parseInt(hex.slice(i, i + 2), 16) * 0.3 + [16, 26, 53][k] * 0.7)).join(',')})`));
    return c;
  }
  function draw() {
    const [back, haze, ghost, front] = [prepare(under, w, h), prepare(mist, pane.w, pane.h, 1), prepare(ghosts, pane.w, pane.h, 1), prepare(over, w, h)];
    if (!back || !haze || !ghost || !front || R < 8) return;
    for (const ctx of [haze, ghost]) ctx.translate(-pane.x, -pane.y);
    const [r, x0, y0] = [R, cx, cy];
    const key = `${r} ${density()}`;
    if (art?.key !== key) art = { key, earth: glass(r, EARTH, density()), moon: glass(r * moonR, MOON, density()) };
    const stamp = (ctx: CanvasRenderingContext2D, part: 'body' | 'sheen') => {
      const { earth, moon } = art!;
      ctx.drawImage(earth[part], x0 - earth.reach, y0 - earth.reach, 2 * earth.reach, 2 * earth.reach);
      if (moonAlpha < 0.02) return;
      ctx.globalAlpha = moonAlpha;
      ctx.drawImage(moon[part], x0 + moonX * r - moon.reach, y0 - moonY * r - moon.reach, 2 * moon.reach, 2 * moon.reach);
      ctx.globalAlpha = 1;
    };
    stamp(front, 'sheen');
    const placed = [...crafts.values()].map((c) => {
      const loop = loopOf(c);
      return { c, loop, p: at(loop, c.a), reach: 0 };
    });
    placed.sort((a, b) => a.p[2] - b.p[2]);
    const here = placed.flatMap(({ c }) => [...c.riders.values()].filter((q) => q.here));
    drawLand(front, haze, new Set(flags ? here.map((q) => q.stay.person.nationality[0]) : []));

    const [X, Y] = [(p: V3) => x0 + p[0] * r, (p: V3) => y0 - p[1] * r];
    // Past the edge of the glass the far side is sharp; behind it, the same marks go on a layer that is blurred.
    const layers = (far: boolean) => (far ? [back, ghost] : [front]);

    const turned = sweep(speed);
    const arc = Math.abs(turned);
    /** 1 at rest, when a crew keeps together, to 0 when each person has a lane. */
    const loose = 1 - smooth(arc, 0, 0.9);
    /** 1 until the pace is too much for names that come and go. */
    const calm = 1 - smooth(arc, 1.6, 3.4);
    const dot = dotSize();
    for (const ctx of [back, ghost, front]) ctx.lineCap = ctx.lineJoin = 'round';

    // Loops
    if (loose > 0.02)
      for (const { c, loop } of placed) {
        const paths = [new Path2D(), new Path2D()];
        let prev = at(loop, 0);
        const n = c.kind === 'orbit' ? 120 : 60;
        for (let i = 1; i <= n; i++) {
          const p = at(loop, (i / n) * TAU);
          const path = paths[prev[2] + p[2] < 0 ? 1 : 0];
          path.moveTo(X(prev), Y(prev));
          path.lineTo(X(p), Y(p));
          prev = p;
        }
        for (const ctx of layers(false).concat(layers(true))) {
          ctx.lineWidth = ctx === ghost ? 2 : 1;
          ctx.strokeStyle = `rgba(214,228,255,${(ctx === ghost ? 0.6 : 0.42) * c.alpha * loose})`;
          ctx.stroke(paths[ctx === front ? 0 : 1]);
        }
      }

    // People
    for (const it of placed) {
      const { c, loop } = it;
      const span = (c.site ? HOP : c.r) * r;
      const ring = c.count > 1 ? Math.min(dot * 0.52, c.gap * 0.35) : dot * 0.52;
      const width = dot + (ring - dot) * smooth(arc, 0, 2.4);
      for (const q of c.riders.values()) {
        const k = lens.key(q.stay);
        const color = highlight && k !== highlight ? dim(lens.cat(k).color) : lens.cat(k).color;
        const b = width * ease(q.size);
        const lane = (q.lane * c.gap * (1 - loose)) / span;
        const [ox, oy] = [q.seat[0] * dot * loose, q.seat[1] * dot * loose];
        const place = c.a - q.lag * loose - q.trail * (1 - loose);
        // On a hop they wait on the ground for their turn, and nothing trails into it.
        const head = c.site ? Math.max(0, place) : place;
        const tail = c.site && arc < TAU ? Math.min(arc, head) : turned;
        const from = at(loop, head, lane);
        const [hx, hy] = [X(from) + ox, Y(from) + oy];
        if (q.here) it.reach = Math.max(it.reach, Math.hypot(ox, oy));
        const code = q.stay.person.nationality[0];
        /** A flag gives way to its colour as soon as it stretches. */
        const flag = flags ? (1 - smooth(arc, 0.02, 0.35)) * ease(q.size) : 0;

        // A line home for each person in view whose country faces us.
        const home = flag > 0.02 ? homeOf(code) : undefined;
        const v = home && onGround(home[0] * RAD, home[1] * RAD);
        const seen = from[2] >= 0 ? 1 : smooth(Math.hypot(hx - x0, hy - y0) / r, 1, 1.12);
        if (v && v[2] > 0.03 && seen > 0.02) {
          const [gx, gy] = [X(v), Y(v)];
          const [ax, ay] = [(gx + hx) / 2 - x0, (gy + hy) / 2 - y0];
          const len = Math.hypot(ax, ay) || 1;
          const lift = Math.hypot(gx - hx, gy - hy) * 0.28;
          const tint = NATION_COLORS[code] ?? '#ffffff';
          const fade = Math.min(1, v[2] / 0.25) * flag * seen;
          front.strokeStyle = rgba(tint, 0.62 * fade);
          front.lineWidth = 1.3;
          front.beginPath();
          front.moveTo(gx, gy);
          front.quadraticCurveTo(x0 + ax + (ax / len) * lift, y0 + ay + (ay / len) * lift, hx, hy);
          front.stroke();
          front.fillStyle = rgba(tint, fade);
          front.beginPath();
          front.arc(gx, gy, 2.6, 0, 7);
          front.fill();
        }

        if (Math.abs(tail) < 0.01) {
          for (const ctx of layers(from[2] < 0)) {
            ctx.fillStyle = color;
            if (ctx !== ghost) [ctx.shadowColor, ctx.shadowBlur] = [color, 7];
            ctx.beginPath();
            ctx.arc(hx, hy, b, 0, 7);
            ctx.fill();
            ctx.shadowBlur = 0;
          }
        } else {
          // One stroke for each stretch of even width on one side of the glass.
          const n = arc >= TAU ? 120 : Math.ceil(12 + (arc / TAU) * 84);
          const shape = arc >= TAU ? () => b : profile((Math.abs(tail) * span) / 2, b, Math.abs(tail) / TAU);
          let path: Path2D | null = null;
          let wide = 0;
          let far = false;
          const ink = () => {
            if (!path) return;
            for (const ctx of layers(far)) {
              ctx.strokeStyle = color;
              ctx.lineWidth = wide;
              ctx.stroke(path);
            }
          };
          let [prev, was] = [from, shape(-1)];
          for (let i = 1; i <= n; i++) {
            const u = arc >= TAU ? (2 * i) / n - 1 : -Math.cos((Math.PI * i) / n);
            const p = at(loop, head - (tail * (u + 1)) / 2, lane);
            const now = shape(u);
            const side = prev[2] + p[2] < 0;
            if (!path || side !== far || Math.abs(now + was - wide) > 0.3) {
              ink();
              path = new Path2D();
              path.moveTo(X(prev) + ox, Y(prev) + oy);
              [wide, far] = [now + was, side];
            }
            path.lineTo(X(p) + ox, Y(p) + oy);
            [prev, was] = [p, now];
          }
          ink();
        }
        if (flag > 0.05) for (const ctx of layers(from[2] < 0)) drawFlag(ctx, code, hx, hy, (dot - 1.6) * flag);
      }

    }

    // Names: under the crew at rest, and at the foot of the orbit when they go round too fast to follow.
    front.textAlign = 'center';
    front.font = `500 ${w < 500 ? 11 : 12.5}px ${FONT}`;
    const feet: [x: number, y: number, half: number][] = [];
    // Stations come first and keep their place, whatever flies past.
    for (const { c, loop, p, reach } of placed.sort((a, b) => +b.c.station - +a.c.station || (a.c.key < b.c.key ? -1 : 1))) {
      const half = front.measureText(c.label).width / 2 + 5;
      const write = (x: number, y: number, a: number, foot = false) => {
        if (a < 0.02) return;
        x = clamp(x, half, w - half);
        if (foot) {
          while (feet.some((f) => Math.abs(f[0] - x) < f[2] + half && Math.abs(f[1] - y) < 14)) y += 15;
          feet.push([x, y, half]);
        }
        front.globalAlpha = a;
        label(front, c.label, x, y);
        front.globalAlpha = 1;
      };
      const hidden = p[2] < 0 && Math.hypot(p[0], p[1]) < 1;
      // Where the crew keeps close to one place, its name stays there too.
      if (c.site) write(X(loop.o), Y(loop.o) + 18, c.alpha * calm);
      else if (c.kind === 'moon') write(X(loop.o), Y(loop.o) + moonR * r + reach * 0.6 + dot + 15, c.alpha * calm);
      else {
        write(X(p), Y(p) + reach + dot + 15, c.alpha * (1 - smooth(arc, 0.1, 0.5)) * (hidden ? 0.7 : 1));
        if (c.sign < 0.02) continue;
        let low = at(loop, 0);
        for (let i = 1; i < 60; i++) {
          const q = at(loop, (i / 60) * TAU);
          if (q[1] < low[1]) low = q;
        }
        write(X(low), Y(low) + c.gap * c.count * 0.35 + 17, c.alpha * c.sign * (c.station ? 1 : calm), true);
      }
    }
    stamp(back, 'body');
  }

  let visible = false;
  let raf = 0;
  let last = 0;
  function frame(ms: number) {
    step(Math.min(0.1, Math.max(0, ms - last) / 1000));
    last = ms;
    draw();
    raf = visible && !still ? requestAnimationFrame(frame) : 0;
  }
  /** Everything where it will end up, for a still picture. */
  function rest() {
    shown = t;
    speed = 0;
    muster(t, t, t);
    for (const [key, c] of crafts) {
      for (const [s, r] of c.riders) {
        if (r.here) [r.size, r.seat, r.lane, r.lag] = [1, r.toSeat, r.toLane, r.toLag];
        else c.riders.delete(s);
      }
      c.alpha = 1;
      c.gap = gapFor(c);
      if (!c.riders.size) crafts.delete(key);
    }
    mooned = [...crafts.values()].some((c) => c.kind === 'moon');
    moonAlpha = mooned ? 1 : 0;
    aim(1e3);
    draw();
  }
  $effect(() => {
    if (!still) return;
    void [w, h, t, stays, face, highlight, flown, lens, flags];
    rest();
  });
  $effect(() => {
    if (flags) void loadFlags().then(() => still && rest());
  });
  $effect(() => {
    const io = new IntersectionObserver(([e]) => {
      visible = e.isIntersecting;
      if (visible && !raf && !still) {
        last = performance.now();
        shown = t;
        raf = requestAnimationFrame(frame);
      }
    });
    io.observe(over);
    return () => {
      io.disconnect();
      cancelAnimationFrame(raf);
      raf = 0;
      visible = false;
    };
  });

  let turning = $state(false);
  let from = 0;
  function turn(e: PointerEvent) {
    if (!turning) return;
    cam += (e.clientX - from) / R;
    from = e.clientX;
    if (still) rest();
  }

  const summary = $derived.by(() => {
    const by = new Map<string, number>();
    for (const s of aboardAt(stays, t)) {
      const id = whereAt(s, t);
      const k = ds.destById.get(id)?.name ?? id;
      by.set(k, (by.get(k) ?? 0) + 1);
    }
    return [...by].map(([k, n]) => `${k}: ${n}`).join('; ') || 'Nobody in space';
  });
</script>

<div class="globe" class:turning bind:clientWidth={w} bind:clientHeight={h}>
  <canvas bind:this={under} aria-hidden="true"></canvas>
  <div class="glass" style:left="{pane.x}px" style:top="{pane.y}px" style:width="{pane.w}px" style:height="{pane.h}px" style:clip-path={cut}>
    <canvas bind:this={mist} aria-hidden="true" style:filter="blur({(R * 0.0125).toFixed(2)}px)"></canvas>
    <canvas bind:this={ghosts} aria-hidden="true" style:filter="blur({(R * 0.021).toFixed(2)}px)"></canvas>
  </div>
  <canvas
    bind:this={over}
    role="img"
    aria-label="Globe with everyone in space on this date. {summary}."
    onpointerdown={(e) => {
      turning = true;
      from = e.clientX;
      over.setPointerCapture(e.pointerId);
    }}
    onpointermove={turn}
    onpointerup={() => (turning = false)}
    onpointercancel={() => (turning = false)}
  ></canvas>
</div>

<style>
  .globe,
  .glass,
  canvas {
    position: absolute;
  }
  .globe,
  canvas {
    inset: 0;
  }
  .globe {
    cursor: grab;
  }
  .globe.turning {
    cursor: grabbing;
  }
  canvas {
    display: block;
    width: 100%;
    height: 100%;
    touch-action: pan-y;
  }
</style>
