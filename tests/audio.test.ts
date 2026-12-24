import { describe, expect, it } from 'vitest';
import { pluck, ringTime, roundOff, woodenBox } from '../src/audio/comb.ts';
import { midi, wav } from '../src/audio/files.ts';
import { arrange } from '../src/engine/arrange.ts';
import { BOXES } from '../src/engine/boxes.ts';
import type { Day } from '../src/engine/weather.ts';

const RATE = 44_100;
const loudest = (sound: Float32Array, from = 0, to = sound.length) => {
  let peak = 0;
  for (let i = Math.floor(from); i < to && i < sound.length; i++) peak = Math.max(peak, Math.abs(sound[i]!));
  return peak;
};

describe('the comb', () => {
  it('rings every tooth in tune, without clipping, and lets it fade', () => {
    for (const { midi: note } of BOXES[30].teeth) {
      const sound = pluck(note, RATE);
      expect(sound.every(Number.isFinite)).toBe(true);
      expect(loudest(sound)).toBeGreaterThan(0.05);
      expect(loudest(sound)).toBeLessThan(0.95);
      expect(loudest(sound, sound.length * 0.93)).toBeLessThan(0.004);
      // Zero crossings in the clean part of the tail give the pitch.
      const from = Math.floor(ringTime(note) * 0.35 * RATE);
      const to = from + Math.floor(0.25 * RATE);
      let first = -1;
      let last = -1;
      let crossings = -1;
      for (let i = from; i < to; i++) {
        if (sound[i]! <= 0 && sound[i + 1]! > 0) {
          const at = i + sound[i]! / (sound[i]! - sound[i + 1]!);
          if (first < 0) first = at;
          last = at;
          crossings++;
        }
      }
      const heard = (crossings * RATE) / (last - first);
      expect(Math.abs(1200 * Math.log2(heard / (440 * 2 ** ((note - 69) / 12))))).toBeLessThan(3);
    }
  });

  it('sits in a wooden box that answers more softly than the comb speaks', () => {
    for (const side of woodenBox(RATE)) {
      expect(side.every(Number.isFinite)).toBe(true);
      expect(loudest(side, side.length * 0.9)).toBeLessThan(0.002);
      expect(Math.sqrt(side.reduce((sum, value) => sum + value * value, 0))).toBeLessThan(0.5);
    }
  });

  it('leaves soft playing alone and never clips, however many teeth ring', () => {
    let before = -Infinity;
    for (let x = -20; x <= 20; x += 0.01) {
      const out = roundOff(x);
      expect(Math.abs(out)).toBeLessThan(1);
      expect(out).toBeGreaterThanOrEqual(before);
      if (Math.abs(x) < 0.7) expect(out).toBe(x);
      before = out;
    }
  });
});

const day: Day = {
  place: { name: 'Bogotá', region: 'Colombia', latitude: 4.6, longitude: -74.1, timeZone: 'America/Bogota' },
  date: '2000-01-01', start: Date.UTC(2000, 0, 1, 5), usual: 14, midnight: 10, sunrise: [6.1], sunset: [18],
  hours: Array.from({ length: 24 }, (_, h) => ({
    clock: { hour: h, minute: 0 }, temperature: 14 - 5 * Math.cos(((h - 3) / 12) * Math.PI), rain: h === 15 ? 2 : 0, snow: 0, cloud: 50, wind: 10,
  })),
};

describe('the files', () => {
  it('writes a MIDI file with one note for each hole', async () => {
    const strip = arrange(day, BOXES[30]);
    const bytes = new Uint8Array(await midi(strip, 'Bogotá, 1 January 2000', 66).arrayBuffer());
    expect(String.fromCharCode(...bytes.slice(0, 4))).toBe('MThd');
    const view = new DataView(bytes.buffer);
    expect(view.getUint32(18)).toBe(bytes.length - 22);
    // Walk the track the way a player does.
    let at = 22;
    let notes = 0;
    let sounding = 0;
    const number = () => { let value = 0; for (;;) { const byte = bytes[at++]!; value = value * 128 + (byte & 127); if (byte < 128) return value; } };
    for (;;) {
      number();
      const status = bytes[at++]!;
      if (status === 0xff) {
        const type = bytes[at++]!;
        const size = number();
        at += size;
        if (type === 0x2f) break;
      } else if (status === 0xc0) at += 1;
      else {
        if (status === 0x90) { notes++; sounding++; } else sounding--;
        at += 2;
      }
    }
    expect(at).toBe(bytes.length);
    expect(notes).toBe(strip.holes.length);
    expect(sounding).toBe(0);
  });

  it('writes a WAV file that says how long it is', async () => {
    const file = wav([new Float32Array(100).fill(0.5), new Float32Array(100).fill(-2)], RATE);
    const view = new DataView(await file.arrayBuffer());
    expect(view.byteLength).toBe(444);
    expect(view.getUint32(40, true)).toBe(400);
    expect(view.getInt16(44, true)).toBe(16_384);
    expect(view.getInt16(46, true)).toBe(-32_767);
  });
});
