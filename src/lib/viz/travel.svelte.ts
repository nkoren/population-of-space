// The date a view shows, as something that travels: towards a goal, for as long as it takes at a
// speed the eye can follow. The view owns the date; this moves it.
import { YEAR, still } from '$lib/data/time';
import { TOP, halt, plan, retime, type Run } from './run';

export class Travel {
  /** Where the date is heading, or where it rests. */
  goal = $state(0);
  /** Running until told to stop. */
  playing = $state(false);
  /** Under way, by any means but the reader's hand. */
  moving = $state(false);
  /** Too fast to read a number that changes with the date. */
  fast = $state(false);

  #read: () => number;
  #write: (t: number) => void;
  #raf = 0;
  /** ms of calendar per second */
  #speed = 0;

  constructor(read: () => number, write: (t: number) => void) {
    this.#read = read;
    this.#write = write;
    this.goal = read();
  }

  /** Cuts to a date and rests there. */
  set(t: number) {
    this.stop();
    this.goal = t;
    this.#write(t);
  }
  /** Runs to a date, carrying on from whatever speed it has. */
  to(goal: number, { top = TOP, skip = false, play = false } = {}) {
    const from = this.#read();
    if (still || (goal === from && !this.#speed)) return this.set(goal);
    this.#go(goal, plan(goal - from, this.#speed, top, skip), play);
  }
  #go(goal: number, run: Run, play: boolean) {
    cancelAnimationFrame(this.#raf);
    const from = this.#read();
    this.goal = goal;
    this.playing = play;
    this.moving = true;
    const start = performance.now();
    const tick = (ms: number) => {
      const s = Math.max(0, ms - start) / 1000;
      if (s >= run.time) return this.set(goal);
      const [moved, speed] = run.at(s);
      this.#speed = speed;
      this.fast = Math.abs(speed) > 0.5 * YEAR;
      this.#write(from + moved);
      this.#raf = requestAnimationFrame(tick);
    };
    this.#raf = requestAnimationFrame(tick);
  }
  /** Slows to a stop close to here. */
  pause() {
    const run = halt(this.#speed);
    this.#go(this.#read() + run.at(run.time)[0], run, false);
  }
  /** Plays on at another speed, in years per second. */
  pace(top: number) {
    const run = this.playing && retime(this.goal - this.#read(), this.#speed, top);
    if (run) this.#go(this.goal, run, true);
  }
  /** Drops everything. The date stays where it is. */
  stop() {
    cancelAnimationFrame(this.#raf);
    this.#speed = 0;
    this.playing = this.moving = this.fast = false;
  }
}
