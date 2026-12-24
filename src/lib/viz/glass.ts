// The parts of a frosted-glass ball that hold still. They are painted once for each size and stamped
// on every frame: the body, which covers what is behind the ball, and the sheen, which goes over what
// shows through it.

export interface Glass {
  body: HTMLCanvasElement;
  sheen: HTMLCanvasElement;
  /** Both pictures reach this far from the centre. */
  reach: number;
}
interface Tones {
  halo: string | null;
  /** from the lit side to the edge */
  body: [string, string, string, string];
  /** light gathered on the side away from the lamp */
  glow: string;
  veil: string;
}
export const EARTH: Tones = { halo: '104,160,255', body: ['#2a4677', '#182c57', '#0d1938', '#13244c'], glow: '116,172,255', veil: '178,206,255' };
export const MOON: Tones = { halo: null, body: ['#8b909c', '#5b606d', '#353945', '#4a4f5d'], glow: '232,236,246', veil: '236,240,250' };

let grain: HTMLCanvasElement | undefined;
/** Fine noise, the same every time. */
function noise(): HTMLCanvasElement {
  if (grain) return grain;
  grain = document.createElement('canvas');
  grain.width = grain.height = 128;
  const ctx = grain.getContext('2d')!;
  const px = ctx.createImageData(128, 128);
  let x = 1;
  for (let i = 0; i < px.data.length; i += 4) {
    x = (x * 48271) % 2147483647;
    px.data[i] = px.data[i + 1] = px.data[i + 2] = x & 64 ? 255 : 0;
    px.data[i + 3] = (x >> 8) & 31;
  }
  ctx.putImageData(px, 0, 0);
  return grain;
}

export function glass(R: number, tones: Tones, density: number): Glass {
  const reach = Math.ceil(R * 1.36);
  const sheet = () => {
    const c = document.createElement('canvas');
    c.width = c.height = Math.ceil(2 * reach * density);
    const ctx = c.getContext('2d')!;
    ctx.setTransform(density, 0, 0, density, reach * density, reach * density);
    return { c, ctx };
  };
  const wash = (ctx: CanvasRenderingContext2D, x: number, y: number, r0: number, r1: number, stops: [number, string][], over = R) => {
    const g = ctx.createRadialGradient(x * R, y * R, r0 * R, x * R, y * R, r1 * R);
    for (const [at, color] of stops) g.addColorStop(at, color);
    ctx.fillStyle = g;
    ctx.beginPath();
    ctx.arc(0, 0, over, 0, 7);
    ctx.fill();
  };

  const body = sheet();
  if (tones.halo) {
    wash(body.ctx, 0, 0, 0.94, 1.34, [
      [0, `rgba(${tones.halo},0.4)`],
      [0.16, `rgba(${tones.halo},0.2)`],
      [0.5, `rgba(${tones.halo},0.06)`],
      [1, `rgba(${tones.halo},0)`],
    ], reach);
  }
  const [a, b, c, d] = tones.body;
  body.ctx.fillStyle = c;
  body.ctx.beginPath();
  body.ctx.arc(0, 0, R, 0, 7);
  body.ctx.fill();
  wash(body.ctx, -0.34, -0.42, 0.05, 1.5, [
    [0, a],
    [0.38, b],
    [0.78, c],
    [1, d],
  ]);
  wash(body.ctx, 0.46, 0.54, 0, 0.8, [
    [0, `rgba(${tones.glow},0.2)`],
    [1, `rgba(${tones.glow},0)`],
  ]);

  const sheen = sheet();
  const s = sheen.ctx;
  // Milky all over, thicker where the glass curves away.
  wash(s, 0, 0, 0, 1, [
    [0, `rgba(${tones.veil},0.05)`],
    [0.62, `rgba(${tones.veil},0.06)`],
    [0.88, `rgba(${tones.veil},0.14)`],
    [1, `rgba(${tones.veil},0.34)`],
  ]);
  s.save();
  s.beginPath();
  s.arc(0, 0, R, 0, 7);
  s.clip();
  s.setTransform(1, 0, 0, 1, 0, 0);
  s.fillStyle = s.createPattern(noise(), 'repeat')!;
  s.fillRect(0, 0, sheen.c.width, sheen.c.height);
  s.restore();
  wash(s, -0.42, -0.52, 0, 0.72, [
    [0, 'rgba(255,255,255,0.24)'],
    [0.4, 'rgba(255,255,255,0.09)'],
    [1, 'rgba(255,255,255,0)'],
  ]);
  const rim = s.createLinearGradient(-R * 0.7, -R * 0.7, R * 0.7, R * 0.7);
  rim.addColorStop(0, 'rgba(255,255,255,0.85)');
  rim.addColorStop(0.45, `rgba(${tones.veil},0.22)`);
  rim.addColorStop(1, `rgba(${tones.veil},0.5)`);
  s.strokeStyle = rim;
  s.lineWidth = Math.max(0.8, R * 0.007);
  s.beginPath();
  s.arc(0, 0, R - s.lineWidth / 2, 0, 7);
  s.stroke();
  return { body: body.c, sheen: sheen.c, reach };
}
