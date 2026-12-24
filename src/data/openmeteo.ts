/** Weather and places from Open-Meteo, asked straight from the visitor's browser. */

import { addDays, isRealDate, parseDate } from '../engine/time.ts';
import { cutDay, type Day, type Hourly, type Place } from '../engine/weather.ts';

const ARCHIVE = 'https://archive-api.open-meteo.com/v1/archive';
const SEARCH = 'https://geocoding-api.open-meteo.com/v1/search';
/** The first full day of the record: the hours before it are needed too, east of Greenwich. */
export const FIRST_DAY = '1940-01-02';

export class ServiceError extends Error {}

/** The service turns away too many questions at once, so they wait in line. */
const LINES = 4;
let busy = 0;
const waiting: (() => void)[] = [];

async function inLine<T>(work: () => Promise<T>): Promise<T> {
  if (busy >= LINES) await new Promise<void>((resolve) => waiting.push(resolve));
  busy++;
  try {
    return await work();
  } finally {
    busy--;
    waiting.shift()?.();
  }
}

const pause = (milliseconds: number) => new Promise((resolve) => setTimeout(resolve, milliseconds));

async function ask<T>(url: string, signal?: AbortSignal): Promise<T> {
  for (let attempt = 0; ; attempt++) {
    let response: Response;
    try {
      response = await inLine(() => fetch(url, signal ? { signal } : {}));
    } catch (error) {
      if (signal?.aborted) throw error;
      throw new ServiceError('The weather archive did not answer. Check your connection and try again.');
    }
    if (response.ok) return response.json() as Promise<T>;
    if (response.status !== 429) throw new ServiceError('The weather archive could not answer. Try again in a moment.');
    if (attempt === 3) throw new ServiceError('The weather archive is busy. Wait a minute and try again.');
    await pause(400 * 2 ** attempt);
    signal?.throwIfAborted();
  }
}

interface Found {
  results?: { name: string; latitude: number; longitude: number; timezone?: string; country?: string; admin1?: string }[];
}

export async function findPlaces(text: string, signal?: AbortSignal): Promise<Place[]> {
  const query = new URLSearchParams({ name: text, count: '6', language: 'en', format: 'json' });
  const { results = [] } = await ask<Found>(`${SEARCH}?${query}`, signal);
  return results.flatMap(({ name, latitude, longitude, timezone, country, admin1 }) => (timezone ? [{
    name, latitude, longitude, timeZone: timezone,
    region: [admin1 === name ? undefined : admin1, country].filter(Boolean).join(', '),
  }] : []));
}

interface Archive {
  hourly: { time: string[] } & Record<'temperature_2m' | 'rain' | 'snowfall' | 'cloud_cover' | 'wind_speed_10m', (number | null)[]>;
}

/** Older days come from one single reanalysis, so that a day and what is usual can be compared. */
const settled = (date: string, today: string): Record<string, string> => (date < addDays(today, -14) ? { models: 'era5_seamless' } : {});

/** The hours around a civil day, in UTC: a local day starts up to 12 hours before or after. */
export async function fetchRecord(place: Place, date: string, today: string, signal?: AbortSignal): Promise<Hourly> {
  const last = addDays(date, 1);
  const query = new URLSearchParams({
    latitude: String(place.latitude), longitude: String(place.longitude),
    start_date: addDays(date, -1), end_date: last < today ? last : today,
    hourly: 'temperature_2m,rain,snowfall,cloud_cover,wind_speed_10m', timezone: 'GMT', ...settled(date, today),
  });
  const { hourly } = await ask<Archive>(`${ARCHIVE}?${query}`, signal);
  return {
    first: Date.parse(`${hourly.time[0]}Z`), temperature: hourly.temperature_2m, rain: hourly.rain,
    snow: hourly.snowfall, cloud: hourly.cloud_cover, wind: hourly.wind_speed_10m,
  };
}

/** The same week in the ten nearest years, without the year itself. */
export function neighbourWeeks(date: string, today: string): [from: string, to: string][] {
  const [year] = parseDate(date);
  const sameDay = (other: number) => {
    const moved = `${other}${date.slice(4)}`;
    return isRealDate(moved) ? moved : `${other}-02-28`;
  };
  return Array.from({ length: 41 }, (_, i) => year - 20 + i)
    .filter((other) => other !== year)
    .map((other): [string, string] => [addDays(sameDay(other), -3), addDays(sameDay(other), 3)])
    .filter(([from, to]) => from >= '1940-01-01' && to <= addDays(today, -14))
    .sort((a, b) => Math.abs(parseDate(a[1])[0] - year) - Math.abs(parseDate(b[1])[0] - year) || (a[0] < b[0] ? -1 : 1))
    .slice(0, 10);
}

export async function fetchUsual(place: Place, date: string, today: string, signal?: AbortSignal): Promise<number | null> {
  const weeks = await Promise.allSettled(neighbourWeeks(date, today).map(async ([from, to]) => {
    const query = new URLSearchParams({
      latitude: String(place.latitude), longitude: String(place.longitude), start_date: from, end_date: to,
      daily: 'temperature_2m_mean', timezone: place.timeZone, models: 'era5_seamless',
    });
    const { daily } = await ask<{ daily: { temperature_2m_mean: (number | null)[] } }>(`${ARCHIVE}?${query}`, signal);
    return daily.temperature_2m_mean.filter((value): value is number => value !== null);
  }));
  const values = weeks.flatMap((week) => (week.status === 'fulfilled' && week.value.length >= 5 ? [week.value] : []));
  if (values.length < 6) return null;
  const all = values.flat();
  return all.reduce((sum, value) => sum + value, 0) / all.length;
}

export async function fetchDay(place: Place, date: string, today: string, signal?: AbortSignal): Promise<Day> {
  const [record, usual] = await Promise.all([
    fetchRecord(place, date, today, signal), fetchUsual(place, date, today, signal),
  ]);
  return cutDay(place, date, record, usual);
}
