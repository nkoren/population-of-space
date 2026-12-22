<script lang="ts">
  /**
   * Schematic globe: everyone in space at one instant, as dots gathered at the station or craft
   * they flew to. Orbits are not to scale. Drawn on a canvas that only animates while on screen,
   * and stands still for readers who prefer reduced motion.
   */
  import { landDots } from '$lib/charts/land';
  import type { Dataset, Stay } from '$lib/data/types';
  import { BLUE, PINK } from './colors';

  let { ds, aboard }: { ds: Dataset; aboard: Stay[] } = $props();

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
    women: number;
    men: number;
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

  const land = landDots();
  const reduced = typeof matchMedia !== 'undefined' && matchMedia('(prefers-reduced-motion: reduce)').matches;
  const TILT = 20 * RAD;
  const [ct, st] = [Math.cos(TILT), Math.sin(TILT)];
  const tilt = ([x, y, z]: V3): V3 => [x, y * ct - z * st, y * st + z * ct];
  function onOrbit(o: Orbit, a: number): V3 {
    const x0 = Math.cos(a) * o.r;
    const z0 = Math.sin(a) * o.r;
    const y = z0 * Math.sin(o.inc);
    const z1 = z0 * Math.cos(o.inc);
    const [c, s] = [Math.cos(o.node), Math.sin(o.node)];
    return tilt([x0 * c + z1 * s, y, -x0 * s + z1 * c]);
  }

  const crafts = new Map<string, Craft>();
  const speed = (o: Orbit) => 0.2 / o.r;
  /** Phase that puts a newly arrived craft on the near side, clear of the ones already up. */
  function enter(o: Orbit): number {
    const T = reduced ? 0 : performance.now() / 1000;
    const others = [...crafts.values()].flatMap((c) => (c.orbit && c.live ? [onOrbit(c.orbit, c.orbit.phase - T * speed(c.orbit))] : []));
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
    return best + T * speed(o);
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
    for (const [key, g] of groups) {
      const women = g.filter((s) => s.person.sex === 'F').length;
      const f = g[0].up;
      const st = STATIONS[key];
      const q = hash(key);
      const had = crafts.get(key);
      const orbit: Orbit | null = had ? had.orbit : st ? { ...st } : f.destination === 'moon' ? null : { r: 1.2, inc: (28 + 37 * q) * RAD, node: q * 6.28, phase: 0 };
      if (!had && orbit) orbit.phase = enter(orbit);
      const c = had ?? {
        key,
        label: st ? st.label : f.name,
        orbit,
        women: 0,
        men: 0,
        alpha: 0,
        live: true,
      };
      c.women = women;
      c.men = g.length - women;
      crafts.set(key, c);
    }
  }

  function draw(ms: number) {
    const ctx = canvas?.getContext('2d');
    if (!ctx || !w || !h) return;
    const dpr = Math.min(2, window.devicePixelRatio || 1);
    if (canvas.width !== Math.round(w * dpr) || canvas.height !== Math.round(h * dpr)) {
      canvas.width = Math.round(w * dpr);
      canvas.height = Math.round(h * dpr);
    }
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    ctx.clearRect(0, 0, w, h);
    const R = Math.min(w / 3.3, h / 3.15);
    // Beside the readout on narrow screens, centred otherwise.
    const cx = w < 600 ? w - R * 1.5 - 14 : w / 2;
    const cy = h / 2;
    const T = reduced ? 0 : ms / 1000;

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

    // Land dots, in three brightness bands from limb to centre.
    const spin = T * 0.05 + 0.6;
    const [cs, sn] = [Math.cos(spin), Math.sin(spin)];
    const bands = [new Path2D(), new Path2D(), new Path2D()];
    const size = Math.max(1, R * 0.0135);
    for (let i = 0; i < land.length; i += 3) {
      const x = land[i] * cs + land[i + 2] * sn;
      const z0 = -land[i] * sn + land[i + 2] * cs;
      const y = land[i + 1] * ct - z0 * st;
      const z = land[i + 1] * st + z0 * ct;
      if (z < 0.05) continue;
      const s = size * (0.5 + z * 0.6);
      bands[z < 0.35 ? 0 : z < 0.7 ? 1 : 2].rect(cx + x * R - s, cy - y * R - s, 2 * s, 2 * s);
    }
    ['rgba(156,195,255,0.28)', 'rgba(156,195,255,0.5)', 'rgba(190,215,255,0.74)'].forEach((c, i) => {
      ctx.fillStyle = c;
      ctx.fill(bands[i]);
    });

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

    // Orbits and their people, farthest first.
    const placed = [...crafts.values()].map((c) => {
      const p: V3 = c.orbit ? onOrbit(c.orbit, c.orbit.phase - T * speed(c.orbit)) : [(mx - cx) / R, (cy - my) / R - 0.4, 1];
      return { c, p };
    });
    placed.sort((a, b) => a.p[2] - b.p[2]);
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
    const dot = Math.max(3.4, Math.min(6, R * 0.03));
    ctx.textAlign = 'center';
    for (const { c, p } of placed) {
      if (c.alpha < 0.01) continue;
      const x = cx + p[0] * R;
      const y = cy - p[1] * R;
      const behind = p[2] < 0 && Math.hypot(p[0], p[1]) < 1.05;
      const a = c.alpha * (behind ? 0.4 : 1);
      const n = c.women + c.men;
      ctx.globalAlpha = a;
      let reach = 0;
      for (let i = 0; i < n; i++) {
        const woman = i < c.women;
        const d = n === 1 ? 0 : dot * 1.75 * Math.sqrt(i + 0.35);
        const ang = i * 2.39996;
        const px = x + d * Math.cos(ang);
        const py = y + d * Math.sin(ang);
        reach = Math.max(reach, d);
        ctx.shadowColor = woman ? PINK : BLUE;
        ctx.shadowBlur = woman ? 16 : 5;
        ctx.fillStyle = woman ? PINK : BLUE;
        ctx.beginPath();
        ctx.arc(px, py, woman ? dot * 1.12 : dot * 0.92, 0, 7);
        ctx.fill();
      }
      ctx.shadowBlur = 0;
      ctx.font = `500 ${w < 500 ? 11 : 12.5}px 'IBM Plex Sans', system-ui, sans-serif`;
      const ly = y + reach + dot + 15;
      ctx.lineWidth = 3;
      ctx.strokeStyle = 'rgba(4,6,13,0.85)';
      const half = ctx.measureText(c.label).width / 2 + 5;
      const lx = Math.max(half, Math.min(w - half, x));
      ctx.strokeText(c.label, lx, ly);
      ctx.fillStyle = '#f2f4f8';
      ctx.fillText(c.label, lx, ly);
      ctx.globalAlpha = 1;
    }
  }

  let visible = false;
  let raf = 0;
  let last = 0;
  function frame(ms: number) {
    const k = Math.min(1, (ms - last) / 220);
    last = ms;
    for (const [key, c] of crafts) {
      c.alpha += ((c.live ? 1 : 0) - c.alpha) * k;
      if (!c.live && c.alpha < 0.02) crafts.delete(key);
    }
    draw(ms);
    raf = visible && !reduced ? requestAnimationFrame(frame) : 0;
  }
  function still() {
    for (const [key, c] of crafts) {
      if (c.live) c.alpha = 1;
      else crafts.delete(key);
    }
    draw(0);
  }
  $effect(() => {
    sync(aboard);
    void w;
    void h;
    if (reduced) still();
  });
  $effect(() => {
    const io = new IntersectionObserver(([e]) => {
      visible = e.isIntersecting;
      if (visible && !raf && !reduced) {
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

  const summary = $derived.by(() => {
    const by = new Map<string, number>();
    for (const s of aboard) {
      const k = ds.destById.get(s.up.destination)?.name ?? s.up.destination;
      by.set(k, (by.get(k) ?? 0) + 1);
    }
    return [...by].map(([k, n]) => `${k}: ${n}`).join('; ') || 'Nobody in space';
  });
</script>

<div class="globe" bind:clientWidth={w} bind:clientHeight={h}>
  <canvas bind:this={canvas} role="img" aria-label="Globe with everyone in space on this date. {summary}."></canvas>
</div>

<style>
  .globe {
    position: absolute;
    inset: 0;
  }
  canvas {
    display: block;
    width: 100%;
    height: 100%;
  }
</style>
