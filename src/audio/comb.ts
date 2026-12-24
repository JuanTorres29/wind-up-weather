/**
 * The sound of a steel comb, worked out rather than recorded.
 *
 * A tooth is a bar held at one end. Such a bar does not ring in whole-number overtones: its second
 * and third modes lie 6.27 and 17.55 times above the first, which is the glassy "ting" of a music
 * box. High modes die first, and so do high teeth.
 *
 * How loud each mode is and how long it rings were set beside six recordings of real boxes:
 * https://commons.wikimedia.org/wiki/Category:Audio_files_of_music_boxes
 */

import { dice } from '../engine/arrange.ts';

const frequency = (midi: number) => 440 * 2 ** ((midi - 69) / 12);

/** Seconds until a tooth has faded by 60 dB. */
export const ringTime = (midi: number) => 4.4 * (frequency(midi) / 175) ** -0.42;

const MODES = [
  // times the pitch, loudness, share of the ringing time
  [1, 1, 1],
  [2, 0.09, 0.6],
  [6.267, 0.07, 0.3],
  [17.547, 0.03, 0.1],
] as const;

/** A comb this small stirs little air at a low pitch, so deep tones come out thin. */
const heard = (tone: number) => tone / Math.hypot(tone, 1500);

/** One pluck of a tooth. */
export function pluck(midi: number, rate: number): Float32Array<ArrayBuffer> {
  const pitch = frequency(midi);
  const ring = ringTime(midi);
  const sound = new Float32Array(Math.ceil(ring * 1.1 * rate));
  for (const [ratio, gain, share] of MODES) {
    const tone = pitch * ratio;
    if (tone > rate * 0.42) continue;
    // High teeth are shorter and stiffer: less of the upper modes is heard.
    const level = heard(tone) * (ratio === 1 ? gain : gain * Math.min(1, (520 / pitch) ** 0.7));
    const turn = 2 * Math.cos((2 * Math.PI * tone) / rate);
    const fade = 10 ** (-3 / (ring * share * rate));
    // A decaying sine from two multiplications a sample.
    let before = 0;
    let now = Math.sin((2 * Math.PI * tone) / rate) * fade;
    for (let i = 1; i < sound.length; i++) {
      sound[i]! += now * level;
      const next = turn * fade * now - fade * fade * before;
      before = now;
      now = next;
    }
  }
  // The pin slips off the tip of the tooth.
  const random = dice(`tooth ${midi}`);
  let low = 0;
  for (let i = 0; i < rate * 0.006; i++) {
    const noise = random() * 2 - 1;
    low += (noise - low) * 0.35;
    sound[i]! += (noise - low) * 0.16 * Math.exp(-i / (rate * 0.0012));
  }
  // Small teeth are lifted less. The first millisecond rises so that it does not crack.
  const size = 0.46 * (440 / pitch) ** 0.28;
  const rise = rate * 0.0009;
  const end = sound.length;
  const tail = rate * 0.03;
  for (let i = 0; i < end; i++) sound[i]! *= size * Math.min(1, i / rise) * Math.min(1, (end - i) / tail);
  return sound;
}

/** The answer of a small wooden box on a table, next to a direct sound of 1: a few early knocks and a short, dark tail. */
export function woodenBox(rate: number): [Float32Array<ArrayBuffer>, Float32Array<ArrayBuffer>] {
  const length = Math.ceil(rate * 0.7);
  return [0, 1].map((side) => {
    const random = dice(`box ${side}`);
    const answer = new Float32Array(length);
    for (const [time, gain] of [[0.0031, 0.24], [0.0067, -0.17], [0.0112, 0.13], [0.0189, 0.09], [0.0297, -0.06]] as const) {
      answer[Math.round((time + side * 0.0007) * rate)]! += gain;
    }
    let dark = 0;
    for (let i = Math.round(rate * 0.004); i < length; i++) {
      const softness = 0.45 * Math.exp(-i / (rate * 0.12)) + 0.08;
      dark += ((random() * 2 - 1) - dark) * softness;
      answer[i]! += dark * 0.014 * Math.exp((-6.9 * i) / (rate * 0.55));
    }
    return answer;
  }) as [Float32Array<ArrayBuffer>, Float32Array<ArrayBuffer>];
}

const STRAIGHT = 0.7;
const TOP = 0.98;

/** Leaves ordinary playing alone and rounds off what is louder, so that no pile of teeth can clip. */
export function roundOff(x: number): number {
  const size = Math.abs(x);
  if (size <= STRAIGHT) return x;
  return Math.sign(x) * (STRAIGHT + (TOP - STRAIGHT) * Math.tanh((size - STRAIGHT) / (TOP - STRAIGHT)));
}
