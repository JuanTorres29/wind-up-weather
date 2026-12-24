/** Everything the page says about a day. */

import { DAY_SLOTS, SLOTS_PER_HOUR } from '../engine/arrange.ts';
import { HORIZON, sunAltitude } from '../engine/sun.ts';
import { localTime, parseDate } from '../engine/time.ts';
import type { Day, Hour } from '../engine/weather.ts';

export type Unit = 'C' | 'F';

export const MONTHS = [
  'January', 'February', 'March', 'April', 'May', 'June', 'July', 'August', 'September', 'October', 'November', 'December',
] as const;
const WEEKDAYS = ['Sunday', 'Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday'] as const;
const NUMBERS = ['twelve', 'one', 'two', 'three', 'four', 'five', 'six', 'seven', 'eight', 'nine', 'ten', 'eleven'] as const;

const capital = (text: string) => text.charAt(0).toUpperCase() + text.slice(1);
const minus = (value: number) => String(value === 0 ? 0 : value).replace('-', '−');

export const inUnit = (celsius: number, unit: Unit) => (unit === 'C' ? celsius : (celsius * 9) / 5 + 32);
export const degrees = (celsius: number, unit: Unit) => `${minus(Math.round(inUnit(celsius, unit)))} °${unit}`;

export function longDate(date: string): string {
  const [year, month, day] = parseDate(date);
  return `${day} ${MONTHS[month - 1]} ${year}`;
}

export function weekday(date: string): string {
  const [year, month, day] = parseDate(date);
  return WEEKDAYS[new Date(Date.UTC(year, month - 1, day)).getUTCDay()]!;
}

/** `9 am`, `noon`, `11:32 pm`. */
export function shortClock(hour: number, minute = 0): string {
  if (minute === 0 && hour === 0) return 'midnight';
  if (minute === 0 && hour === 12) return 'noon';
  return `${hour % 12 || 12}${minute ? `:${String(minute).padStart(2, '0')}` : ''} ${hour < 12 ? 'am' : 'pm'}`;
}

/** `Nine in the morning`. */
export function clockWords(hour: number, minute = 0): string {
  if (minute === 0 && hour === 0) return 'Midnight';
  if (minute === 0 && hour === 12) return 'Noon';
  const part = hour < 12 ? 'in the morning' : hour < 18 ? 'in the afternoon' : hour < 21 ? 'in the evening' : 'at night';
  const time = minute ? `${hour % 12 || 12}:${String(minute).padStart(2, '0')}` : NUMBERS[hour % 12]!;
  return `${capital(time)} ${part}`;
}

/** What a clock showed so many hours after midnight, also on days when the clocks change. */
export function clockAt(day: Day, hours: number): string {
  const { hour, minute } = localTime(day.place.timeZone, day.start + Math.round(hours * 60) * 60_000);
  return shortClock(hour, minute);
}

/** The American Meteorological Society calls rain heavy from 7.6 mm in an hour and light up to 2.5. */
function falling({ rain, snow }: Hour): string {
  const wet = rain < 0.1 ? '' : rain < 0.5 ? 'a few drops' : rain < 2.5 ? 'light rain' : rain < 7.6 ? 'steady rain' : rain < 20 ? 'heavy rain' : 'a downpour';
  const white = snow < 0.01 ? '' : snow < 0.1 ? 'a few flakes of snow' : snow < 1 ? 'light snow' : snow < 3 ? 'snow' : 'heavy snow';
  if (wet && white) return 'rain and snow together';
  return wet || white;
}

/** Beaufort, in the words he used for what the wind does on land. */
function blowing(wind: number): string {
  if (wind < 6) return 'hardly any wind';
  if (wind < 20) return 'leaves rustling';
  if (wind < 39) return 'branches moving';
  if (wind < 62) return 'whole trees swaying';
  if (wind < 89) return 'a gale blowing';
  return 'a storm blowing';
}

function overhead(cloud: number, night: boolean): string {
  if (cloud < 10) return night ? 'clear sky, stars out' : 'clear sky';
  if (cloud < 30) return 'a few clouds';
  if (cloud <= 70) return 'broken cloud';
  return cloud <= 90 ? 'mostly cloudy' : 'overcast';
}

export interface Reading { when: string; temperature: string; sky: string }

/** One hour of the day in three short sentences. */
export function reading(day: Day, hour: number, unit: Unit): Reading {
  if (hour >= 24) {
    const end = localTime(day.place.timeZone, day.start + 24 * 3_600_000);
    const same = end.hour === 0 && end.minute === 0;
    return { when: same ? 'Midnight again.' : `${clockWords(end.hour, end.minute)}.`, temperature: `${degrees(day.midnight, unit)}.`, sky: 'The day is over.' };
  }
  const now = day.hours[hour]!;
  const next = day.hours[hour + 1]?.temperature ?? day.midnight;
  const all = [...day.hours.map((item) => item.temperature), day.midnight];
  const drift = next - now.temperature;
  const wide = Math.max(...all) - Math.min(...all) >= 2;
  const note = wide && now.temperature === Math.max(...all) ? ', the warmest hour'
    : wide && now.temperature === Math.min(...all) ? ', the coldest hour'
      : drift >= 0.8 ? ' and climbing' : drift <= -0.8 ? ' and falling' : '';
  const night = sunAltitude(day.start + (hour + 0.5) * 3_600_000, day.place.latitude, day.place.longitude) < -6;
  const wet = falling(now);
  const sky = wet
    ? now.cloud < 30 ? wet : `${wet} ${now.cloud <= 70 ? 'under broken cloud' : 'under a grey sky'}`
    : overhead(now.cloud, night);
  return {
    when: `${clockWords(now.clock.hour, now.clock.minute)}.`,
    temperature: `${degrees(now.temperature, unit)}${note}.`,
    sky: `${capital(night ? sky.replace('a grey sky', 'thick cloud') : sky)}, ${blowing(now.wind)}.`,
  };
}

export const readingText = (day: Day, hour: number, unit: Unit) => Object.values(reading(day, hour, unit)).join(' ');

/** The whole day in one breath. */
export function summary(day: Day, unit: Unit): string {
  const all = [...day.hours.map((item) => item.temperature), day.midnight];
  const rain = day.hours.reduce((sum, hour) => sum + hour.rain, 0);
  const snow = day.hours.reduce((sum, hour) => sum + hour.snow, 0);
  const number = (value: number) => Math.round(inUnit(value, unit));
  const low = number(Math.min(...all));
  const high = number(Math.max(...all));
  const amounts = [
    rain >= 0.1 ? (unit === 'C' ? `${rain < 1 ? rain.toFixed(1) : Math.round(rain)} mm of rain` : `${(rain / 25.4).toFixed(2)} in of rain`) : '',
    snow >= 0.05 ? (unit === 'C' ? `${snow < 1 ? snow.toFixed(1) : Math.round(snow)} cm of snow` : `${(snow / 2.54).toFixed(1)} in of snow`) : '',
  ].filter(Boolean);
  const up = sunAltitude(day.start, day.place.latitude, day.place.longitude) > HORIZON;
  const sun = [
    ...day.sunrise.map((hours) => `sunrise at ${clockAt(day, hours)}`),
    ...day.sunset.map((hours) => `sunset at ${clockAt(day, hours)}`),
  ];
  return [
    `A ${weekday(day.date)} of ${low === high ? minus(low) : `${minus(low)} to ${minus(high)}`} °${unit}`,
    amounts.length ? amounts.join(' and ') : 'no rain',
    ...(sun.length ? sun : [up ? 'the sun never sets' : 'the sun never rises']),
  ].join(', ') + (day.usual === null ? '.' : `. That week is usually around ${degrees(day.usual, unit)}.`);
}

export const hourOf = (position: number) => Math.max(0, Math.min(24, Math.floor(position / SLOTS_PER_HOUR + 1e-6)));
export const atEnd = (position: number) => position >= DAY_SLOTS;

export function windInUnit(speed: number, unit: Unit): string {
  return unit === 'C' ? `${Math.round(speed)} km/h` : `${Math.round(speed / 1.609344)} mph`;
}
export function rainInUnit(millimetres: number, unit: Unit): string {
  return unit === 'C' ? `${millimetres.toFixed(1)} mm` : `${(millimetres / 25.4).toFixed(2)} in`;
}
export function snowInUnit(centimetres: number, unit: Unit): string {
  return unit === 'C' ? `${centimetres.toFixed(1)} cm` : `${(centimetres / 2.54).toFixed(1)} in`;
}
