import * as fc from 'fast-check';
import { describe, expect, it } from 'vitest';
import { EXAMPLES } from '../src/data/days.ts';
import saved from '../src/data/examples.json' with { type: 'json' };
import { fromLink, toLink } from '../src/data/link.ts';
import { isRealDate } from '../src/engine/time.ts';
import type { Day } from '../src/engine/weather.ts';
import { clockWords, longDate, readingText, shortClock, summary, weekday } from '../src/text/words.ts';

const days = EXAMPLES.map(({ id, place, date }) => ({ place, date, ...(saved as unknown as Record<string, Omit<Day, 'place' | 'date'>>)[id]! }));

describe('words', () => {
  it('has something to say about every hour', () => {
    for (const day of days) {
      for (const unit of ['C', 'F'] as const) {
        for (let hour = 0; hour <= 24; hour++) expect(readingText(day, hour, unit)).toMatch(/^[A-Z0-9][^]*−?\d+ °[CF][^]*\.$/);
        expect(`${readingText(day, 5, unit)} ${summary(day, unit)}`).not.toMatch(/undefined|NaN|null| {2}/);
      }
    }
    expect(readingText(days[0]!, 15, 'C')).toBe('Three in the afternoon. 27 °C, the warmest hour. A few drops under broken cloud, leaves rustling.');
    expect(readingText(days[0]!, 24, 'F')).toBe('Midnight again. 68 °F. The day is over.');
  });

  it('names days and hours', () => {
    expect(weekday('1969-08-17')).toBe('Sunday');
    expect(weekday('2000-02-29')).toBe('Tuesday');
    expect(longDate('1987-10-16')).toBe('16 October 1987');
    expect([0, 9, 12, 21].map((hour) => shortClock(hour))).toEqual(['midnight', '9 am', 'noon', '9 pm']);
    expect(shortClock(0, 30)).toBe('12:30 am');
    expect([0, 1, 12, 13, 18, 23].map((hour) => clockWords(hour)))
      .toEqual(['Midnight', 'One in the morning', 'Noon', 'One in the afternoon', 'Six in the evening', 'Eleven at night']);
  });
});

describe('the link of a day', () => {
  it('brings back what was put in', async () => {
    await fc.assert(fc.property(
      fc.constantFrom(...days), fc.string({ maxLength: 40 }), fc.constantFrom('30', '20', '15'), (day, words, box) => {
        const note = words.replace(/[\p{Cc}\p{Cf}]/gu, '').trim();
        const back = fromLink(toLink({ place: day.place, date: day.date, note }, box as '30'))!;
        expect(back.box).toBe(box);
        expect(back.request).toEqual({ place: { ...day.place, latitude: Number(day.place.latitude.toFixed(4)), longitude: Number(day.place.longitude.toFixed(4)) }, date: day.date, note });
      }), { numRuns: 500 });
  });

  it('takes nothing on trust', async () => {
    for (const hash of ['', '#', '#moon', '#day=1996-02-30&at=1,2&zone=UTC&place=x', '#day=1996-02-03&at=91,2&zone=UTC&place=x',
      '#day=1996-02-03&at=,&zone=UTC&place=x', '#day=1996-02-03&at=1,2&zone=Mars/Base&place=x', '#day=1996-02-03&at=1,2&zone=UTC&place=']) {
      expect(fromLink(hash)).toBeNull();
    }
    await fc.assert(fc.property(fc.string(), (hash) => { const link = fromLink(hash); if (link) expect(isRealDate(link.request.date)).toBe(true); }));
  });
});
