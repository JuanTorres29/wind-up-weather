import type { Place } from '../engine/weather.ts';

export interface Example { id: string; place: Place; date: string; story: string }

/** Days worth hearing. The first one opens the page. */
export const EXAMPLES: Example[] = [
  {
    id: 'bethel', date: '1969-08-17',
    place: { name: 'Bethel', region: 'New York, United States', latitude: 41.7013, longitude: -74.8803, timeZone: 'America/New_York' },
    story: 'Some 400,000 people on a dairy farm, and a storm in the middle of the afternoon.',
  },
  {
    id: 'buenos-aires', date: '2007-07-09',
    place: { name: 'Buenos Aires', region: 'Argentina', latitude: -34.6131, longitude: -58.3772, timeZone: 'America/Argentina/Buenos_Aires' },
    story: 'Independence Day, and the first snow on the city since 1918.',
  },
  {
    id: 'cape-kennedy', date: '1969-07-16',
    place: { name: 'Cape Kennedy', region: 'Florida, United States', latitude: 28.6084, longitude: -80.6043, timeZone: 'America/New_York' },
    story: 'Three people leave for the Moon at 9:32 in the morning.',
  },
  {
    id: 'brighton', date: '1987-10-16',
    place: { name: 'Brighton', region: 'England, United Kingdom', latitude: 50.8225, longitude: -0.1372, timeZone: 'Europe/London' },
    story: 'The Great Storm comes in from the Channel before dawn.',
  },
  {
    id: 'cherrapunji', date: '1995-06-16',
    place: { name: 'Cherrapunji', region: 'Meghalaya, India', latitude: 25.2777, longitude: 91.7265, timeZone: 'Asia/Kolkata' },
    story: 'The second of the two wettest days in a row ever measured.',
  },
  {
    id: 'everest', date: '1953-05-29',
    place: { name: 'Mount Everest', region: 'Nepal', latitude: 27.9881, longitude: 86.925, timeZone: 'Asia/Kathmandu' },
    story: 'Two climbers stand on the summit at 11:30 in the morning.',
  },
  {
    id: 'tromso', date: '2020-06-21',
    place: { name: 'Tromsø', region: 'Troms, Norway', latitude: 69.6489, longitude: 18.9551, timeZone: 'Europe/Oslo' },
    story: 'The sun does not set, so nothing in the tune runs up or down.',
  },
  {
    id: 'vostok', date: '1983-07-21',
    place: { name: 'Vostok Station', region: 'Antarctica', latitude: -78.4645, longitude: 106.8339, timeZone: 'Antarctica/Vostok' },
    story: 'The coldest day ever measured on the ground, in the middle of a night of months.',
  },
];
