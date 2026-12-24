/** A day fits in the part of the address after the #, which browsers never send to a server. */

import type { BoxId } from '../engine/boxes.ts';
import { isRealDate } from '../engine/time.ts';
import type { Place } from '../engine/weather.ts';

export interface Request {
  place: Place;
  date: string;
  /** A few words printed at the end of the strip. */
  note: string;
}

export const NOTE_LENGTH = 70;
export const MOON = '#moon';

export function toLink({ place, date, note }: Request, box: BoxId = '30'): string {
  const parts = new URLSearchParams({
    day: date, at: `${place.latitude.toFixed(4)},${place.longitude.toFixed(4)}`,
    zone: place.timeZone, place: place.name, in: place.region,
  });
  if (note) parts.set('note', note);
  if (box !== '30') parts.set('box', box);
  // Commas, slashes and spaces are easier on the eye than %2C, %2F and +.
  return `#${parts.toString().replaceAll('%2C', ',').replaceAll('%2F', '/')}`;
}

const clean = (text: string | null, length: number) => (text ?? '').replace(/[\p{Cc}\p{Cf}]/gu, '').trim().slice(0, length);

/** Reads an address back. Anybody can write one, so nothing in it is taken on trust. */
export function fromLink(hash: string): { request: Request; box: BoxId } | null {
  const parts = new URLSearchParams(hash.replace(/^#/, ''));
  const date = parts.get('day') ?? '';
  const [latitude = NaN, longitude = NaN] = (parts.get('at') ?? '').split(',').map((text) => (text.trim() ? Number(text) : NaN));
  const timeZone = parts.get('zone') ?? '';
  const name = clean(parts.get('place'), 80);
  if (!isRealDate(date) || !(Math.abs(latitude) <= 90) || !(Math.abs(longitude) <= 180) || !name) return null;
  try {
    new Intl.DateTimeFormat('en', { timeZone });
  } catch {
    return null;
  }
  if (!timeZone) return null;
  const box = parts.get('box');
  return {
    request: { place: { name, region: clean(parts.get('in'), 120), latitude, longitude, timeZone }, date, note: clean(parts.get('note'), NOTE_LENGTH) },
    box: box === '20' || box === '15' ? box : '30',
  };
}
