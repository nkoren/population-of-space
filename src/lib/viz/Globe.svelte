<script lang="ts">
  /**
   * Schematic globe: everyone in space at one instant, gathered at the station or craft they flew
   * to and coloured by the lens. Orbits are not to scale. Drawn on a canvas that only animates
   * while on screen, and stands still for readers who prefer reduced motion. Drag to turn it.
   */
  import { NATION_COLORS } from '$lib/data/dimensions';
  import type { Lens } from '$lib/data/lens';
  import { still } from '$lib/data/time';
  import type { Dataset, Stay } from '$lib/data/types';
  import { FONT, label, prepare, rgba } from './canvas';
  import { drawFlag, loadFlags } from './flags';
  import { homeOf, land } from './land';

  interface Props {
    ds: Dataset;
    aboard: Stay[];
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
  let { ds, aboard, lens, flags = false, flown = null, face = null, highlight = null, centred = false, size = 1 }: Props = $props();

  let canvas: HTMLCanvasElement;
  let w = $state(0);
  let h = $state(0);

  type V3 = [number, number, number];
  interface Orbit {
    r: number;
    /** inclination and ascending node, radians */
    inc: number;
    node: number;
    phase: number;
  }
  interface Craft {
    key: string;
    label: string;
    orbit: Orbit | null; // null: at the Moon
    crew: Stay[];
    alpha: number;
    live: boolean;
  }
  const RAD = Math.PI / 180;
  // Schematic radii in globe radii; inclinations are the real ones.
  const STATIONS: Record<string, Orbit & { label: string }> = {
    iss: { label: 'ISS', r: 1.34, inc: 51.6 * RAD, node: 0.5, phase: 0 },
    tiangong: { label: 'Tiangong', r: 1.5, inc: 41.5 * RAD, node: 2.6, phase: 0 },
    'salyut-mir': { label: 'Salyut / Mir', r: 1.34, inc: 51.6 * RAD, node: 0.5, phase: 0 },
    skylab: { label: 'Skylab', r: 1.42, inc: 50 * RAD, node: 1.4, phase: 0 },
  };
  const hash = (s: string) => {
    let x = 7;
    for (let i = 0; i < s.length; i++) x = (x * 131 + s.charCodeAt(i) * 977) % 99991;
    return x / 99991;
  };

  // ---- the view: how far the Earth has turned, how far the reader has turned everything, and the tilt
  let clock = 0;
  let spin = 0.6;
  let cam = 0;
  let tilt = 20 * RAD;
  let [ct, st] = [Math.cos(tilt), Math.sin(tilt)];
  const lean = ([x, y, z]: V3): V3 => [x, y * ct - z * st, y * st + z * ct];
  function onOrbit(o: Orbit, a: number): V3 {
    const x0 = Math.cos(a) * o.r;
    const z0 = Math.sin(a) * o.r;
    const y = z0 * Math.sin(o.inc);
    const z1 = z0 * Math.cos(o.inc);
    const [c, s] = [Math.cos(o.node + cam), Math.sin(o.node + cam)];
    return lean([x0 * c + z1 * s, y, -x0 * s + z1 * c]);
  }
  const onGround = (lon: number, lat: number): V3 => {
    const a = lon + spin + cam;
    return lean([Math.cos(lat) * Math.sin(a), Math.sin(lat), Math.cos(lat) * Math.cos(a)]);
  };

  const crafts = new Map<string, Craft>();
  const speed = (o: Orbit) => 0.2 / o.r;
  const place = (o: Orbit) => onOrbit(o, o.phase - clock * speed(o));
  /** Phase that puts a newly arrived craft on the near side, clear of the ones already up. */
  function enter(o: Orbit): number {
    const others = [...crafts.values()].flatMap((c) => (c.orbit && c.live ? [place(c.orbit)] : []));
    let best = 0;
    let top = -Infinity;
    for (let i = 0; i < 48; i++) {
      const a = (i / 48) * 2 * Math.PI;
      const p = onOrbit(o, a);
      const gap = Math.min(0.7, ...others.map((q) => Math.hypot(p[0] - q[0], p[1] - q[1])));
      // Near side, moving into view rather than out of it.
      const score = p[2] * 0.6 + gap * 2.4 + onOrbit(o, a - 0.5)[2] * 0.4;
      if (score > top) [top, best] = [score, a];
    }
    return best + clock * speed(o);
  }
  function sync(up: Stay[]) {
    const groups = new Map<string, Stay[]>();
    for (const s of up) {
      const k = STATIONS[s.up.destination] ? s.up.destination : s.up.id;
      const g = groups.get(k);
      if (g) g.push(s);
      else groups.set(k, [s]);
    }
    for (const c of crafts.values()) c.live = groups.has(c.key);
    for (const [key, crew] of groups) {
      // The last category goes to the middle of the cluster, where it is easiest to pick out.
      crew.sort((a, b) => lens.rank(lens.key(b)) - lens.rank(lens.key(a)) || a.start - b.start);
      const had = crafts.get(key);
      if (had) {
        had.crew = crew;
        continue;
      }
      const s = STATIONS[key];
      const f = crew[0].up;
      const q = hash(key);
      const orbit: Orbit | null = s ? { ...s } : f.destination === 'moon' ? null : { r: 1.2, inc: (28 + 37 * q) * RAD, node: q * 6.28, phase: 0 };
      if (orbit) orbit.phase = enter(orbit);
      crafts.set(key, { key, label: s ? s.label : f.name, orbit, crew, alpha: 0, live: true });
    }
  }

  const ground = land();
  const BLUES = [0.28, 0.5, 0.74];
  function draw() {
    const ctx = prepare(canvas, w, h);
    if (!ctx) return;
    const R = Math.min(w / 3.3, h / 3.15) * size;
    // Beside the readout on narrow screens, centred otherwise.
    const cx = w < 600 && !centred ? w - R * 1.5 - 14 : w / 2;
    const cy = h / 2;

    // Atmosphere and sphere.
    let g = ctx.createRadialGradient(cx, cy, R * 0.92, cx, cy, R * 1.32);
    g.addColorStop(0, 'rgba(76,141,255,0.42)');
    g.addColorStop(0.25, 'rgba(76,141,255,0.13)');
    g.addColorStop(1, 'rgba(76,141,255,0)');
    ctx.fillStyle = g;
    ctx.beginPath();
    ctx.arc(cx, cy, R * 1.32, 0, 7);
    ctx.fill();
    g = ctx.createRadialGradient(cx - R * 0.45, cy - R * 0.5, R * 0.1, cx, cy, R);
    g.addColorStop(0, '#1b3a74');
    g.addColorStop(0.55, '#0c1a3a');
    g.addColorStop(1, '#050915');
    ctx.fillStyle = g;
    ctx.beginPath();
    ctx.arc(cx, cy, R, 0, 7);
    ctx.fill();

    // Land: one path per colour, in three brightness bands from limb to centre.
    const up = new Set(flags ? aboard.map((s) => s.person.nationality[0]) : []);
    const paths = new Map<string, Path2D>();
    const dotSize = Math.max(0.8, R * 0.0098);
    const [cs, sn] = [Math.cos(spin + cam), Math.sin(spin + cam)];
    for (let i = 0; i < ground.lon.length; i++) {
      const cl = Math.cos(ground.lat[i]);
      const lx = cl * Math.sin(ground.lon[i]);
      const lz = cl * Math.cos(ground.lon[i]);
      const ly = Math.sin(ground.lat[i]);
      const z0 = lz * cs - lx * sn;
      const z = ly * st + z0 * ct;
      if (z < 0.05) continue;
      const band = z < 0.35 ? 0 : z < 0.7 ? 1 : 2;
      let color = 'rgba(156,195,255,';
      let a = BLUES[band];
      const code = ground.nation[i] < 0 ? '' : ground.codes[ground.nation[i]];
      if (code && up.has(code)) color = `rgba(${NATION_COLORS[code] ? rgba(NATION_COLORS[code], 1).slice(5, -3) : '255,255,255'},`;
      else if (flown) {
        if (code && flown.has(code)) color = 'rgba(240,198,116,';
        else a *= 0.36;
      }
      const s = dotSize * (0.5 + z * 0.6) * (code && up.has(code) ? 1.25 : 1);
      const key = `${color}${code && up.has(code) ? Math.min(1, a + 0.26) : a})`;
      let p = paths.get(key);
      if (!p) paths.set(key, (p = new Path2D()));
      const x = lx * cs + lz * sn;
      const y = ly * ct - z0 * st;
      p.rect(cx + x * R - s, cy - y * R - s, 2 * s, 2 * s);
    }
    for (const [color, p] of paths) {
      ctx.fillStyle = color;
      ctx.fill(p);
    }

    // Moon, only while someone is there or on the way.
    const moon = [...crafts.values()].filter((c) => !c.orbit).reduce((a, c) => Math.max(a, c.alpha), 0);
    const mx = cx + Math.min(w - cx - R * 0.3, R * 1.95);
    const my = cy - R * 1.12;
    if (moon > 0.01) {
      ctx.globalAlpha = moon;
      g = ctx.createRadialGradient(mx - R * 0.07, my - R * 0.07, 1, mx, my, R * 0.2);
      g.addColorStop(0, '#d9dbe0');
      g.addColorStop(1, '#5b5f6b');
      ctx.fillStyle = g;
      ctx.beginPath();
      ctx.arc(mx, my, R * 0.2, 0, 7);
      ctx.fill();
      ctx.globalAlpha = 1;
    }

    // Orbits, then their people, farthest first.
    const placed = [...crafts.values()]
      .map((c) => ({ c, p: c.orbit ? place(c.orbit) : ([(mx - cx) / R, (cy - my) / R - 0.4, 1] as V3) }))
      .sort((a, b) => a.p[2] - b.p[2]);
    for (const { c } of placed) {
      if (!c.orbit || c.alpha < 0.01) continue;
      const front = new Path2D();
      const back = new Path2D();
      let prev = onOrbit(c.orbit, 0);
      for (let i = 1; i <= 120; i++) {
        const p = onOrbit(c.orbit, (i / 120) * 2 * Math.PI);
        const hidden = p[2] < 0 && Math.hypot(p[0], p[1]) < 1;
        const path = p[2] >= 0 ? front : back;
        if (!hidden) {
          path.moveTo(cx + prev[0] * R, cy - prev[1] * R);
          path.lineTo(cx + p[0] * R, cy - p[1] * R);
        }
        prev = p;
      }
      ctx.lineWidth = 1;
      ctx.strokeStyle = `rgba(255,255,255,${0.12 * c.alpha})`;
      ctx.stroke(back);
      ctx.strokeStyle = `rgba(255,255,255,${0.4 * c.alpha})`;
      ctx.stroke(front);
    }

    const dot = flags ? Math.max(6, Math.min(10, R * 0.046)) : Math.max(3.4, Math.min(6, R * 0.03));
    for (const { c, p } of placed) {
      if (c.alpha < 0.01) continue;
      const x = cx + p[0] * R;
      const y = cy - p[1] * R;
      const behind = p[2] < 0 && Math.hypot(p[0], p[1]) < 1.05;
      const a = c.alpha * (behind ? 0.4 : 1);
      let reach = 0;
      const at = c.crew.map((s, i) => {
        const d = c.crew.length === 1 ? 0 : dot * (flags ? 1.95 : 1.75) * Math.sqrt(i + 0.35);
        reach = Math.max(reach, d);
        return { s, x: x + d * Math.cos(i * 2.39996), y: y + d * Math.sin(i * 2.39996) };
      });
      if (flags && !behind) {
        // A line home for each person whose country faces us.
        for (const q of at) {
          const home = homeOf(q.s.person.nationality[0]);
          const v = home && onGround(home[0] * RAD, home[1] * RAD);
          if (!v || v[2] < 0.03) continue;
          const [hx, hy] = [cx + v[0] * R, cy - v[1] * R];
          const [ax, ay] = [(hx + q.x) / 2 - cx, (hy + q.y) / 2 - cy];
          const len = Math.hypot(ax, ay) || 1;
          const lift = Math.hypot(hx - q.x, hy - q.y) * 0.28;
          const color = NATION_COLORS[q.s.person.nationality[0]] ?? '#ffffff';
          const fade = Math.min(1, v[2] / 0.25) * c.alpha;
          ctx.strokeStyle = rgba(color, 0.62 * fade);
          ctx.lineWidth = 1.3;
          ctx.beginPath();
          ctx.moveTo(hx, hy);
          ctx.quadraticCurveTo(cx + ax + (ax / len) * lift, cy + ay + (ay / len) * lift, q.x, q.y);
          ctx.stroke();
          ctx.fillStyle = rgba(color, fade);
          ctx.beginPath();
          ctx.arc(hx, hy, 2.6, 0, 7);
          ctx.fill();
        }
      }
      for (const q of at) {
        const k = lens.key(q.s);
        const strong = highlight ? k === highlight : lens.id === 'sex' && k === 'F';
        const color = lens.cat(k).color;
        ctx.globalAlpha = a * (highlight && !strong ? 0.28 : 1);
        ctx.shadowColor = color;
        ctx.shadowBlur = strong ? 16 : 5;
        ctx.fillStyle = color;
        ctx.beginPath();
        ctx.arc(q.x, q.y, flags ? dot : lens.id === 'sex' ? dot * (strong ? 1.12 : 0.92) : dot, 0, 7);
        ctx.fill();
        ctx.shadowBlur = 0;
        if (flags) drawFlag(ctx, q.s.person.nationality[0], q.x, q.y, dot - 1.6);
      }
      ctx.globalAlpha = a;
      ctx.textAlign = 'center';
      ctx.font = `500 ${w < 500 ? 11 : 12.5}px ${FONT}`;
      const half = ctx.measureText(c.label).width / 2 + 5;
      label(ctx, c.label, Math.max(half, Math.min(w - half, x)), y + reach + dot + 15);
      ctx.globalAlpha = 1;
    }
  }

  let visible = false;
  let raf = 0;
  let last = 0;
  function aim(dt: number) {
    const home = face ? homeOf(face) : undefined;
    if (home && !turning) {
      // The short way round to the nation's longitude, as the reader sees it.
      const goal = -home[0] * RAD - cam;
      const gap = Math.atan2(Math.sin(goal - spin), Math.cos(goal - spin));
      spin += gap * (1 - Math.exp(-dt * 2.4));
    } else if (!turning) spin += dt * 0.05;
    const goal = home ? Math.max(-6, Math.min(34, home[1] * 0.55 + 6)) * RAD : 20 * RAD;
    tilt += (goal - tilt) * (1 - Math.exp(-dt * 2));
    [ct, st] = [Math.cos(tilt), Math.sin(tilt)];
  }
  function frame(ms: number) {
    const dt = Math.min(0.1, (ms - last) / 1000);
    last = ms;
    clock += dt;
    aim(dt);
    for (const [key, c] of crafts) {
      c.alpha += ((c.live ? 1 : 0) - c.alpha) * Math.min(1, dt / 0.22);
      if (!c.live && c.alpha < 0.02) crafts.delete(key);
    }
    draw();
    raf = visible && !still ? requestAnimationFrame(frame) : 0;
  }
  function rest() {
    aim(1e3);
    for (const [key, c] of crafts) {
      if (c.live) c.alpha = 1;
      else crafts.delete(key);
    }
    draw();
  }
  $effect(() => {
    sync(aboard);
    void [w, h, face, highlight, flown, lens];
    if (still) rest();
  });
  $effect(() => {
    if (flags) void loadFlags().then(() => still && rest());
  });
  $effect(() => {
    const io = new IntersectionObserver(([e]) => {
      visible = e.isIntersecting;
      if (visible && !raf && !still) {
        last = performance.now();
        raf = requestAnimationFrame(frame);
      }
    });
    io.observe(canvas);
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
    cam += (e.clientX - from) / (Math.min(w / 3.3, h / 3.15) * size);
    from = e.clientX;
    if (still) rest();
  }

  const summary = $derived.by(() => {
    const by = new Map<string, number>();
    for (const s of aboard) {
      const k = ds.destById.get(s.up.destination)?.name ?? s.up.destination;
      by.set(k, (by.get(k) ?? 0) + 1);
    }
    return [...by].map(([k, n]) => `${k}: ${n}`).join('; ') || 'Nobody in space';
  });
</script>

<div class="globe" class:turning bind:clientWidth={w} bind:clientHeight={h}>
  <canvas
    bind:this={canvas}
    role="img"
    aria-label="Globe with everyone in space on this date. {summary}."
    onpointerdown={(e) => {
      turning = true;
      from = e.clientX;
      canvas.setPointerCapture(e.pointerId);
    }}
    onpointermove={turn}
    onpointerup={() => (turning = false)}
    onpointercancel={() => (turning = false)}
  ></canvas>
</div>

<style>
  .globe {
    position: absolute;
    inset: 0;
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
