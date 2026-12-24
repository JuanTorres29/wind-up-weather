/**
 * The sound of a steel comb, worked out rather than recorded.
 *
 * A tooth is a bar held at one end. Such a bar does not ring in whole-number overtones: its second
 * and third modes lie 6.27 and 17.55 times above the first, which is the glassy "ting" of a music
 * box. High modes die first, and so do high teeth.
 */

import { dice } from '../engine/arrange.ts';

const frequency = (midi: number) => 440 * 2 ** ((midi - 69) / 12);

/** Seconds until a tooth has faded by 60 dB. */
export const ringTime = (midi: number) => 3.4 * (frequency(midi) / 175) ** -0.42;

const MODES = [
  // times the pitch, loudness, share of the ringing time
  [1, 1, 1],
  [2, 0.09, 0.6],
  [6.267, 0.2, 0.22],
  [17.547, 0.05, 0.07],
] as const;

/** One pluck of a tooth, at a peak of about one half. */
export function pluck(midi: number, rate: number): Float32Array<ArrayBuffer> {
  const pitch = frequency(midi);
  const ring = ringTime(midi);
  const sound = new Float32Array(Math.ceil(ring * 1.1 * rate));
  for (const [ratio, gain, share] of MODES) {
    const tone = pitch * ratio;
    if (tone > rate * 0.42) continue;
    // High teeth are shorter and stiffer: less of the upper modes is heard.
    const level = ratio === 1 ? gain : gain * Math.min(1, (520 / pitch) ** 0.7);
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
    sound[i]! += (noise - low) * 0.1 * Math.exp(-i / (rate * 0.0012));
  }
  // Smaller teeth move less air. The first millisecond rises so that it does not crack.
  const size = 0.46 * (440 / pitch) ** 0.28;
  const rise = rate * 0.0009;
  const end = sound.length;
  const tail = rate * 0.03;
  for (let i = 0; i < end; i++) sound[i]! *= size * Math.min(1, i / rise) * Math.min(1, (end - i) / tail);
  return sound;
}

/** The answer of a small wooden box on a table: a few early knocks and a short, dark tail. */
export function woodenBox(rate: number): [Float32Array<ArrayBuffer>, Float32Array<ArrayBuffer>] {
  const length = Math.ceil(rate * 0.7);
  return [0, 1].map((side) => {
    const random = dice(`box ${side}`);
    const answer = new Float32Array(length);
    for (const [time, gain] of [[0.0031, 0.5], [0.0067, -0.36], [0.0112, 0.27], [0.0189, 0.18], [0.0297, -0.13]] as const) {
      answer[Math.round((time + side * 0.0007) * rate)]! += gain;
    }
    let dark = 0;
    for (let i = Math.round(rate * 0.004); i < length; i++) {
      const softness = 0.45 * Math.exp(-i / (rate * 0.12)) + 0.08;
      dark += ((random() * 2 - 1) - dark) * softness;
      answer[i]! += dark * 0.16 * Math.exp((-6.9 * i) / (rate * 0.55));
    }
    return answer;
  }) as [Float32Array<ArrayBuffer>, Float32Array<ArrayBuffer>];
}
