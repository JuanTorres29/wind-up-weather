import { sunTimes } from './sun.ts';
import { localTime, startOfDay } from './time.ts';

export interface Place {
  name: string;
  /** Region and country, for telling two places with the same name apart. */
  region: string;
  latitude: number;
  longitude: number;
  timeZone: string;
}

/** One hour of the day, from `clock` until the next one. */
export interface Hour {
  clock: { hour: number; minute: number };
  /** °C at the start of the hour. */
  temperature: number;
  /** Millimetres of rain that fell during the hour. */
  rain: number;
  /** Centimetres of snow that fell during the hour. */
  snow: number;
  /** Per cent of the sky, averaged over the hour. */
  cloud: number;
  /** km/h, averaged over the hour. */
  wind: number;
}

export interface Day {
  place: Place;
  date: string;
  /** The instant of local midnight. */
  start: number;
  hours: Hour[];
  /** °C at the end of the day. */
  midnight: number;
  /** Average °C of that week of the year in the ten nearest years. */
  usual: number | null;
  /** Hours after midnight. Empty when the sun does not cross the horizon. */
  sunrise: number[];
  sunset: number[];
}

/** Hourly values in UTC. Rain and snow at an hour are what fell in the hour before it. */
export interface Hourly {
  /** Instant of the first value. */
  first: number;
  temperature: (number | null)[];
  rain: (number | null)[];
  snow: (number | null)[];
  cloud: (number | null)[];
  wind: (number | null)[];
}

const HOUR = 3_600_000;

export class MissingWeather extends Error {}

/** Cuts the 24 hours that follow local midnight out of the UTC record. */
export function cutDay(place: Place, date: string, record: Hourly, usual: number | null): Day {
  const start = startOfDay(place.timeZone, date);
  const at = (values: (number | null)[], instant: number): number => {
    const position = (instant - record.first) / HOUR;
    const index = Math.floor(position);
    const low = values[index];
    const high = position === index ? low : values[index + 1];
    if (low == null || high == null) throw new MissingWeather(`No weather for ${place.name} on ${date}`);
    return low + (high - low) * (position - index);
  };
  const during = (values: (number | null)[], from: number): number => {
    const position = (from - record.first) / HOUR;
    const index = Math.floor(position);
    const share = position - index;
    const first = values[index + 1];
    const second = share === 0 ? 0 : values[index + 2];
    if (first == null || second == null) throw new MissingWeather(`No weather for ${place.name} on ${date}`);
    return Math.max(0, first * (1 - share) + second * share);
  };
  const hours = Array.from({ length: 24 }, (_, h): Hour => {
    const from = start + h * HOUR;
    const { hour, minute } = localTime(place.timeZone, from);
    return {
      clock: { hour, minute },
      temperature: at(record.temperature, from),
      rain: during(record.rain, from),
      snow: during(record.snow, from),
      cloud: (at(record.cloud, from) + at(record.cloud, from + HOUR)) / 2,
      wind: (at(record.wind, from) + at(record.wind, from + HOUR)) / 2,
    };
  });
  const sun = sunTimes(start, place.latitude, place.longitude);
  return {
    place, date, start, hours,
    midnight: at(record.temperature, start + 24 * HOUR),
    usual, sunrise: sun.rise, sunset: sun.set,
  };
}
