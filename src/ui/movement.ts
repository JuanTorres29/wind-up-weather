/** The clockwork: moves the paper, by hand or by itself, and plucks a tooth for every hole that passes. */

import { DAY_SLOTS, SLOTS_PER_HOUR, type Hole } from '../engine/arrange.ts';

/** One turn of the crank is one bar of the waltz, which is three hours. */
export const TURN = 3 * SLOTS_PER_HOUR;
export const END = DAY_SLOTS + 5;

type Mode = 'rest' | 'hand' | 'coast' | 'auto' | 'feed' | 'step';

export interface Listener {
  /** The paper moved. */
  move(position: number): void;
  /** A hole passes in `wait` seconds. */
  pluck(line: number, wait: number): void;
  /** Turning by itself, or not any more. */
  auto?(on: boolean): void;
}

export class Movement {
  position = 0;
  private velocity = 0;
  private target = 0;
  private mode: Mode = 'rest';
  private before = 0;
  private frame = 0;
  private since = 0;
  private start = 0;
  private holes: Hole[] = [];
  private playNext = false;
  private readonly listener: Listener;
  private readonly pace: number;

  constructor(listener: Listener, pace: number) {
    this.listener = listener;
    this.pace = pace;
  }

  get turning() { return this.mode === 'auto'; }

  /** Puts in another strip, and plays it as soon as it is in place if asked to. */
  load(holes: Hole[], feed: number, play = false) {
    this.set('rest');
    this.holes = holes;
    this.velocity = 0;
    this.playNext = play;
    if (feed > 0) {
      this.start = -feed;
      this.place(-feed);
      this.set('feed');
    } else {
      this.place(0);
      if (play) this.play();
    }
  }

  play() {
    if (this.mode === 'feed' || this.position < 0) this.place(0);
    if (this.position >= DAY_SLOTS) this.place(0);
    this.set('auto');
  }

  stop() { if (this.mode !== 'rest') this.set('coast'); }

  /** Stops at once, without rolling on. */
  halt() { this.velocity = 0; this.set('rest'); }

  hold() {
    if (this.position < 0) this.place(0);
    this.target = this.position;
    this.set('hand');
  }
  /** Slots forward, or back when negative. */
  pull(slots: number) {
    this.target = Math.max(0, Math.min(END, this.target + slots));
  }
  release() { if (this.mode === 'hand') this.set('coast'); }

  /** Rolls to a place on the strip, for the keyboard. */
  go(slots: number) {
    const from = this.mode === 'step' ? this.target : Math.max(0, this.position);
    this.target = Math.max(0, Math.min(END, from + slots));
    this.set('step');
  }

  /** Puts the paper at a place without playing what lies between. */
  jump(position: number) { this.halt(); this.place(Math.max(0, Math.min(END, position))); }

  destroy() { cancelAnimationFrame(this.frame); this.frame = 0; }

  private set(mode: Mode) {
    const was = this.mode;
    this.mode = mode;
    if ((was === 'auto') !== (mode === 'auto')) this.listener.auto?.(mode === 'auto');
    if (mode === 'rest') { this.destroy(); return; }
    this.since = performance.now();
    if (!this.frame) {
      this.before = this.since;
      this.frame = requestAnimationFrame(this.tick);
    }
  }

  private place(position: number) {
    this.position = position;
    this.listener.move(position);
  }

  private tick = (time: number) => {
    // The first frame can carry an earlier time than the touch that asked for it.
    const now = Math.max(time, this.before);
    const step = Math.min(0.1, (now - this.before) / 1000);
    this.frame = requestAnimationFrame(this.tick);
    if (step === 0) return;
    const from = this.position;
    let to = from;
    let settled = false;
    if (this.mode === 'hand') {
      to = from + (this.target - from) * (1 - Math.exp(-step * 30));
      this.velocity += ((to - from) / step - this.velocity) * (1 - Math.exp(-step * 18));
    } else if (this.mode === 'coast') {
      to = from + this.velocity * step;
      this.velocity *= Math.exp(-step / 0.38);
      settled = Math.abs(this.velocity) < 0.5;
    } else if (this.mode === 'auto') {
      this.velocity += (this.pace - this.velocity) * (1 - Math.exp(-step * 7));
      to = from + this.velocity * step;
      settled = to >= END;
    } else if (this.mode === 'step') {
      const left = this.target - from;
      to = from + Math.sign(left) * Math.min(Math.abs(left), Math.max(this.pace, Math.abs(left) * 4) * step);
      settled = to === this.target;
      this.velocity = 0;
    } else if (this.mode === 'feed') {
      const share = Math.min(1, (now - this.since) / 1400);
      to = this.start * (1 - share) ** 3;
      settled = share === 1;
    }
    to = Math.min(END, this.mode === 'feed' ? to : Math.max(0, to));

    if (to > from && this.mode !== 'feed') {
      // Sound runs a moment behind, so that a late frame still lands every note on its place in time.
      const late = this.mode === 'auto' ? 0.05 : 0.018;
      for (const hole of this.holes) {
        if (hole.slot < from) continue;
        if (hole.slot >= to) break;
        this.listener.pluck(hole.line, late - step + (step * (hole.slot - from)) / (to - from));
      }
    }
    this.before = now;
    this.place(to);
    if (!settled && (to !== END || this.mode === 'hand')) return;
    const next = this.mode === 'feed' && this.playNext;
    this.halt();
    if (next) this.play();
  };
}
