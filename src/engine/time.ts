/**
 * Civil time from the browser's own time-zone data.
 *
 * The weather archive answers in local time, but with today's clock: ask it in December for
 * Florida in July 1969 and every hour comes back one hour early, because summer time is missing.
 * So the app asks for UTC and works out the local day here.
 */

const HOUR = 3_600_000;
const formatters = new Map<string, Intl.DateTimeFormat>();

function formatter(timeZone: string): Intl.DateTimeFormat {
  let found = formatters.get(timeZone);
  if (!found) {
    found = new Intl.DateTimeFormat('en-US', {
      timeZone, hourCycle: 'h23', year: 'numeric', month: 'numeric', day: 'numeric',
      hour: 'numeric', minute: 'numeric', second: 'numeric',
    });
    formatters.set(timeZone, found);
  }
  return found;
}

export interface LocalTime { year: number; month: number; day: number; hour: number; minute: number }

/** What a clock on the wall showed at an instant. */
export function localTime(timeZone: string, instant: number): LocalTime {
  const part: Record<string, number> = {};
  for (const { type, value } of formatter(timeZone).formatToParts(instant)) part[type] = Number(value);
  return { year: part.year!, month: part.month!, day: part.day!, hour: part.hour!, minute: part.minute! };
}

/** The first instant of a civil day, also where the clocks change at midnight. */
export function startOfDay(timeZone: string, date: string): number {
  const [year, month, day] = parseDate(date);
  const wanted = year * 10_000 + month * 100 + day;
  const middle = Date.UTC(year, month - 1, day);
  let before = middle - 16 * HOUR;
  let after = middle + 16 * HOUR;
  while (after - before > 1000) {
    const half = Math.floor((before + after) / 2);
    const local = localTime(timeZone, half);
    if (local.year * 10_000 + local.month * 100 + local.day >= wanted) after = half;
    else before = half;
  }
  return Math.round(after / 1000) * 1000;
}

export function parseDate(date: string): [year: number, month: number, day: number] {
  const match = /^(\d{4})-(\d{2})-(\d{2})$/.exec(date);
  if (!match) throw new Error(`Not a date: ${date}`);
  return [Number(match[1]), Number(match[2]), Number(match[3])];
}

/** Whether a day is on the calendar: 2023-02-29 is not. */
export function isRealDate(date: string): boolean {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(date)) return false;
  const [year, month, day] = parseDate(date);
  const made = new Date(Date.UTC(year, month - 1, day));
  return made.getUTCFullYear() === year && made.getUTCMonth() === month - 1 && made.getUTCDate() === day;
}

export function addDays(date: string, days: number): string {
  const [year, month, day] = parseDate(date);
  return new Date(Date.UTC(year, month - 1, day + days)).toISOString().slice(0, 10);
}
