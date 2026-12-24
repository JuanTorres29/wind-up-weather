import * as fc from 'fast-check';
import { describe, expect, it } from 'vitest';
import {
  arrange, DAY_SLOTS, problems, rainLevel, readTemperature, SLOTS_PER_HOUR, snowLevel, windLevel,
} from '../src/engine/arrange.ts';
import { BOXES, type BoxId } from '../src/engine/boxes.ts';
import type { Day, Hour } from '../src/engine/weather.ts';

const place = { name: 'Somewhere', region: '', latitude: 4.6, longitude: -74.1, timeZone: 'UTC' };

/** Weather far rougher than any real day: every hour is drawn on its own. */
const anyDay = fc.record({
  temperatures: fc.array(fc.double({ min: -89, max: 57, noNaN: true }), { minLength: 25, maxLength: 25 }),
  calm: fc.boolean(),
  hours: fc.array(fc.record({
    rain: fc.oneof(fc.constant(0), fc.double({ min: 0, max: 60, noNaN: true })),
    snow: fc.oneof(fc.constant(0), fc.double({ min: 0, max: 8, noNaN: true })),
    cloud: fc.double({ min: 0, max: 100, noNaN: true }),
    wind: fc.double({ min: 0, max: 200, noNaN: true }),
  }), { minLength: 24, maxLength: 24 }),
  usual: fc.option(fc.double({ min: -70, max: 40, noNaN: true })),
  sunrise: fc.array(fc.double({ min: 0, max: 23.99, noNaN: true }), { maxLength: 1 }),
  sunset: fc.array(fc.double({ min: 0, max: 23.99, noNaN: true }), { maxLength: 1 }),
}).map(({ temperatures, calm, hours, usual, sunrise, sunset }): Day => {
  // Half of the days drift like real ones; the other half jump from hour to hour.
  const values = calm ? temperatures.map((_, h) => temperatures[0]! / 2 + (temperatures[h]! - temperatures[0]!) / 20) : temperatures;
  return {
    place, date: '2000-01-01', start: 0, usual, sunrise, sunset, midnight: values[24]!,
    hours: hours.map((hour, h): Hour => ({ clock: { hour: h, minute: 0 }, temperature: values[h]!, ...hour })),
  };
});
const anyBox = fc.constantFrom<BoxId>('30', '20', '15');
const anyRest = fc.double({ min: 5, max: 12, noNaN: true });

describe('a strip made from any weather', () => {
  it('can always be played: no tooth is asked twice too soon and no two holes touch', async () => {
    await fc.assert(fc.property(anyDay, anyBox, anyRest, (day, id, rest) => {
      expect(problems(arrange(day, BOXES[id], rest))).toEqual([]);
    }), { numRuns: 3000 });
  });

  it('never puts the melody more than one tooth away from the thermometer', async () => {
    await fc.assert(fc.property(anyDay, anyBox, (day, id) => {
      const strip = arrange(day, BOXES[id]);
      const band = strip.box.bands.temperature;
      for (const hole of strip.holes) {
        if (hole.voice !== 'temperature' || hole.slot % SLOTS_PER_HOUR !== 0) continue;
        const read = strip.scale.base + band.indexOf(hole.line) * strip.scale.step;
        expect(Math.abs(read - day.hours[hole.slot / SLOTS_PER_HOUR]!.temperature)).toBeLessThanOrEqual(strip.scale.step + 1e-6);
      }
      expect(readTemperature(strip).some(Number.isNaN)).toBe(false);
    }), { numRuns: 1500 });
  });

  it('shows every hour of rain, snow and wind with its own number of holes', async () => {
    await fc.assert(fc.property(anyDay, anyBox, (day, id) => {
      const strip = arrange(day, BOXES[id]);
      day.hours.forEach((hour, h) => {
        // A hole may sit one slot early when the paper is crowded.
        const count = (voice: string) => strip.holes.filter((hole) => hole.voice === voice
          && hole.slot >= h * SLOTS_PER_HOUR - 1 && hole.slot < (h + 1) * SLOTS_PER_HOUR - 1).length;
        const exact = (voice: string) => strip.holes.filter((hole) => hole.voice === voice
          && hole.slot >= h * SLOTS_PER_HOUR && hole.slot < (h + 1) * SLOTS_PER_HOUR).length;
        const snow = snowLevel(hour.snow);
        expect(exact('rain')).toBe(snow > 0 ? Math.min(2, rainLevel(strip.box, hour.rain)) : rainLevel(strip.box, hour.rain));
        expect(count('snow') > 0).toBe(snow > 0);
        if (h % 3 !== 0) expect(count('wind')).toBe([0, 1, 2, 3, 4][windLevel(hour.wind)]);
        else expect(count('wind')).toBeGreaterThan(0);
      });
    }), { numRuns: 1500 });
  });

  it('is the same strip every time', async () => {
    await fc.assert(fc.property(anyDay, anyBox, (day, id) => {
      expect(arrange(day, BOXES[id])).toEqual(arrange(day, BOXES[id]));
    }), { numRuns: 200 });
  });

  it('starts at midnight and closes on the next one', async () => {
    await fc.assert(fc.property(anyDay, anyBox, (day, id) => {
      const { holes } = arrange(day, BOXES[id]);
      expect(holes[0]!.slot).toBeGreaterThanOrEqual(0);
      expect(holes[0]!.slot).toBeLessThanOrEqual(1);
      expect(holes.filter((hole) => hole.slot >= DAY_SLOTS - 1 && hole.voice === 'midnight').length).toBeGreaterThanOrEqual(2);
      expect(Math.max(...holes.map((hole) => hole.slot))).toBeLessThanOrEqual(DAY_SLOTS + 1);
    }), { numRuns: 500 });
  });
});
