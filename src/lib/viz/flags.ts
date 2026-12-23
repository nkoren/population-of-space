// Flags for the canvases, cut from one sprite. Until it has loaded, drawFlag paints nothing.
import { img } from '$lib/eras';
import { FLAGS, FLAG_COLS } from './flags.gen';

export const SPRITE = img('flags.webp');
export const flagIndex = (code: string) => FLAGS.indexOf(code.toLowerCase());
export const FLAG_ROWS = Math.ceil(FLAGS.length / FLAG_COLS);

let sprite: HTMLImageElement | undefined;
let ready: Promise<void> | undefined;
/** Resolves once the sprite can be drawn. */
export function loadFlags(): Promise<void> {
  return (ready ??= new Promise((done) => {
    const i = new Image();
    i.onload = () => ((sprite = i), done());
    i.onerror = () => done();
    i.src = SPRITE;
  }));
}

/** A round flag centred on x, y. Returns false if there is nothing to draw yet. */
export function drawFlag(ctx: CanvasRenderingContext2D, code: string, x: number, y: number, r: number): boolean {
  const i = flagIndex(code);
  if (!sprite || i < 0) return false;
  const w = sprite.naturalWidth / FLAG_COLS;
  const h = sprite.naturalHeight / FLAG_ROWS;
  ctx.save();
  ctx.beginPath();
  ctx.arc(x, y, r, 0, 7);
  ctx.clip();
  ctx.drawImage(sprite, (i % FLAG_COLS) * w, Math.floor(i / FLAG_COLS) * h, w, h, x - r * 1.5, y - r, r * 3, r * 2);
  ctx.restore();
  return true;
}
