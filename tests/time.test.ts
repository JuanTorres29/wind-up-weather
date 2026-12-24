import { describe, expect, it } from 'vitest';
import { sunTimes } from '../src/engine/sun.ts';
import { addDays, isRealDate, localTime, startOfDay } from '../src/engine/time.ts';
import { cutDay, type Hourly, type Place } from '../src/engine/weather.ts';

const hours = (time: string) => { const [h, m] = time.split(':').map(Number); return h! + m! / 60; };

describe('the local day', () => {
  it('knows that Florida was on summer time in July 1969', () => {
    // Apollo 11 left at 13:32 UTC, 9:32 in the morning by the clocks at the Cape.
    expect(localTime('America/New_York', Date.UTC(1969, 6, 16, 13, 32))).toMatchObject({ hour: 9, minute: 32 });
    expect(startOfDay('America/New_York', '1969-07-16')).toBe(Date.UTC(1969, 6, 16, 4));
  });

  it('starts at half past where the zone does', () => {
    expect(startOfDay('Asia/Kolkata', '1995-06-16')).toBe(Date.UTC(1995, 5, 15, 18, 30));
  });

  it('starts at one o’clock when midnight was skipped', () => {
    // Brazil moved its clocks at midnight until 2018.
    const start = startOfDay('America/Sao_Paulo', '2018-11-04');
    expect(start).toBe(Date.UTC(2018, 10, 4, 3));
    expect(localTime('America/Sao_Paulo', start)).toMatchObject({ day: 4, hour: 1 });
  });

  it('checks the calendar', () => {
    expect(isRealDate('2024-02-29')).toBe(true);
    expect(isRealDate('2023-02-29')).toBe(false);
    expect(isRealDate('1999-13-01')).toBe(false);
    expect(addDays('1999-12-31', 1)).toBe('2000-01-01');
  });
});

describe('the sun', () => {
  it('rises and sets within two minutes of the weather service', () => {
    // Open-Meteo, asked in UTC: 10:35 and 00:21 for Cape Kennedy on 16 July 1969.
    const start = startOfDay('America/New_York', '1969-07-16');
    const { rise, set } = sunTimes(start, 28.5721, -80.648);
    expect(rise).toHaveLength(1);
    expect(Math.abs(rise[0]! - hours('6:35')) * 60).toBeLessThan(2);
    expect(Math.abs(set[0]! - hours('20:21')) * 60).toBeLessThan(2);
  });

  it('never sets at midsummer in Tromsø and never rises at midwinter', () => {
    expect(sunTimes(startOfDay('Europe/Oslo', '2020-06-21'), 69.65, 18.96)).toEqual({ rise: [], set: [] });
    expect(sunTimes(startOfDay('Europe/Oslo', '2020-12-21'), 69.65, 18.96)).toEqual({ rise: [], set: [] });
  });
});

describe('cutting a day out of the record', () => {
  const place: Place = { name: 'Delhi', region: 'India', latitude: 28.6, longitude: 77.2, timeZone: 'Asia/Kolkata' };
  const first = Date.UTC(1995, 5, 15);
  const line = Array.from({ length: 72 }, (_, i) => i);
  const record: Hourly = { first, temperature: line, rain: line.map((i) => (i === 20 ? 4 : 0)), snow: line.map(() => 0), cloud: line, wind: line };

  it('reads between the hours when the zone is half an hour off', () => {
    const day = cutDay(place, '1995-06-16', record, null);
    expect(day.hours).toHaveLength(24);
    expect(day.hours[0]!.temperature).toBeCloseTo(18.5);
    expect(day.midnight).toBeCloseTo(42.5);
    // The rain of 19:00 to 20:00 UTC fell half before and half after 1:00 in Delhi.
    expect(day.hours[0]!.rain).toBeCloseTo(2);
    expect(day.hours[1]!.rain).toBeCloseTo(2);
    expect(day.hours.reduce((sum, hour) => sum + hour.rain, 0)).toBeCloseTo(4);
  });

  it('says so when the record is not complete yet', () => {
    const cut = { ...record, wind: record.wind.map((value, i) => (i > 40 ? null : value)) };
    expect(() => cutDay(place, '1995-06-16', cut, null)).toThrow('No weather for Delhi');
  });
});
