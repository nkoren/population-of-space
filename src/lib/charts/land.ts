/**
 * Land as a dot grid for the story globe: one bit per dot, rows of latitude every 2.6° from 80°S,
 * dots spaced evenly along each row. Sampled from Natural Earth 1:110m land (public domain).
 */
const STEP = 2.6;
const BITS = 'fPx//PH/H9zD//8ByMD//wcADADf/wEAAACAwB8AAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAADAAAAAAAAAAAAAAOAAAAAAAAAAAAAAAAwAAAAAAAAABAAAADAAAAAAAAAAgAAAAgAMAAAAAAABAAAAAAAAfAAAAAAAAAAQIAAAAwAcAAAAAAAAADwAAAAAAPwAA4AAAAHD8AAAAAADgDwAAfAAAAPh/AAAAAADgHwAA/AAAAPD/AQAAAAAA/wAAwA8AAAD/PwAAAAAAwP8AAPDPAACA/x8AAAAAAID/AQDgHwMAAPg/AAAAAAAA/h8AgP8ZAAAA/wEQAAAAAPD/AwDwfwQAAIAjAAAAAAAA/P8AAPA/AAAAAAMAAAAAAAD//wAA+B8AAAAIQAQAAAAAAP//AQD4PwAAgAE4AAAAAAAA/v8DAPB/AAAAAfAAAAAAAAD4/wEAwP8DAAByQQAAAAAAAOD/AQAA/x8AAMwNAAAAAAAAAP8DAAD8/wAAKAYAAAAAAAAA/AMA8Pz/BwBAEAAAAAAAAAD0BwDw//8fAIAAAwAAAAAAAMAAAPD//xOAgAYAAAAAAAAAAwAA+P//BcDAgwAAAAAAAHgAAAD+/78HOHQQAAAAAADADQYAwP///cDDCwAAAAAAAAcCAID///eH3w8AAAAAAMAHAACA///94f+/AAAAAAD4AAAA4P//x///BwAAAACAHwAAAP5/3///HwAAAADA/wEAAP6J////DwAAAAD8fwAAwAf4//8/AAAAAPj/AQDAjP7+/z8IAAAA/n8AABjs7///gQAAAPj/AwBwNMz//48AAAD+/wMAuPf+//8AAAD4/wMA/P///38AAAD/PwCA/////wEAgP/7AND///8/AgD87wEg+f//DwKI/zgAIP///wj4/xgC2P//f4L/jwjg////7/+zEd7//89fywHn/3+EmQeC/wNIeAA8ABgPyATwEwDABwAAAA==';

/** Unit vectors [x, y, z, ...] of every land dot; y is north. */
export function landDots(): Float32Array {
  const bytes = Uint8Array.from(atob(BITS), (c) => c.charCodeAt(0));
  const out: number[] = [];
  let k = 0;
  for (let lat = -80; lat <= 84; lat += STEP) {
    const phi = (lat * Math.PI) / 180;
    const n = Math.round((360 * Math.cos(phi)) / STEP);
    for (let i = 0; i < n; i++, k++) {
      if (!(bytes[k >> 3] & (1 << (k & 7)))) continue;
      const lam = ((-180 + (360 * (i + 0.5)) / n) * Math.PI) / 180;
      out.push(Math.cos(phi) * Math.sin(lam), Math.sin(phi), Math.cos(phi) * Math.cos(lam));
    }
  }
  return new Float32Array(out);
}
