// Canvas plumbing shared by the figures.
export const density = () => Math.min(2, window.devicePixelRatio || 1);
/** Sizes the canvas to its box at the screen's pixel density, or another, and clears it. */
export function prepare(canvas: HTMLCanvasElement | undefined, w: number, h: number, dpr = density()): CanvasRenderingContext2D | null {
  const ctx = canvas?.getContext('2d');
  if (!canvas || !ctx || !w || !h) return null;
  const [W, H] = [Math.round(w * dpr), Math.round(h * dpr)];
  if (canvas.width !== W || canvas.height !== H) [canvas.width, canvas.height] = [W, H];
  ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
  ctx.clearRect(0, 0, w, h);
  return ctx;
}
export const FONT = "'IBM Plex Sans', system-ui, sans-serif";
export const MONO = "'IBM Plex Mono', ui-monospace, monospace";
export const INK = '#f2f4f8';
export const DIM = 'rgba(242, 244, 248, 0.72)';
export const DARK = '#0a0d18';
export const GOLD = '#f0c674';
export const rgba = (hex: string, a: number) => `rgba(${[1, 3, 5].map((i) => parseInt(hex.slice(i, i + 2), 16)).join(',')},${a})`;

/** Text with a dark outline, readable over anything. */
export function label(ctx: CanvasRenderingContext2D, text: string, x: number, y: number, color = INK) {
  ctx.lineWidth = 3;
  ctx.lineJoin = 'round';
  ctx.strokeStyle = 'rgba(4,6,13,0.85)';
  ctx.strokeText(text, x, y);
  ctx.fillStyle = color;
  ctx.fillText(text, x, y);
}
