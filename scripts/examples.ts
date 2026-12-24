/** Saves the weather of the days on the front page, so that they open without a question to anybody. */

import { writeFileSync } from 'node:fs';
import { EXAMPLES } from '../src/data/days.ts';
import { fetchDay } from '../src/data/openmeteo.ts';

const round = (value: number, places: number) => Number(value.toFixed(places));
const today = new Date().toISOString().slice(0, 10);
const saved: Record<string, unknown> = {};
for (const { id, place, date } of EXAMPLES) {
  const { start, hours, midnight, usual, sunrise, sunset } = await fetchDay(place, date, today);
  saved[id] = {
    start, midnight: round(midnight, 1), usual: usual === null ? null : round(usual, 2),
    sunrise: sunrise.map((hour) => round(hour, 3)), sunset: sunset.map((hour) => round(hour, 3)),
    hours: hours.map((hour) => ({
      clock: hour.clock, temperature: round(hour.temperature, 1), rain: round(hour.rain, 2),
      snow: round(hour.snow, 2), cloud: Math.round(hour.cloud), wind: round(hour.wind, 1),
    })),
  };
  console.log(id, hours.map((hour) => Math.round(hour.temperature)).join(' '), '| rain', round(hours.reduce((sum, hour) => sum + hour.rain, 0), 1),
    '| snow', round(hours.reduce((sum, hour) => sum + hour.snow, 0), 1), '| wind', Math.round(Math.max(...hours.map((hour) => hour.wind))), '| usual', usual?.toFixed(1));
}
writeFileSync(new URL('../src/data/examples.json', import.meta.url), `${JSON.stringify(saved)}\n`);
