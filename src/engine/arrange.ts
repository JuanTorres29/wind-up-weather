/**
 * Turns a day of weather into holes on a paper strip.
 *
 * A day is a waltz: 24 hours are eight bars of three beats, and each hour is one beat. The strip
 * is also a chart, so every voice has its own lines and its own rule:
 *
 *   temperature  the melody. One tooth up is so many degrees warmer.
 *   wind         the left hand. It rests when leaves are still and fills in as the wind picks up.
 *   clouds       the chords. Clear sky is major, overcast is its relative minor.
 *   rain         drops on the highest teeth, more of them the harder it rains.
 *   snow         pairs on the highest teeth, falling evenly on the beat.
 *   sun          a run up at sunrise and a run down at sunset.
 *
 * A tooth needs time to come to rest, so two holes on the same line must keep a distance. All
 * positions are counted in slots of a quarter of that distance: whatever the box needs, the strip
 * gets longer or shorter and stays playable.
 */

import type { Box } from './boxes.ts';
import type { Day } from './weather.ts';

export const SLOTS_PER_HOUR = 8;
export const DAY_SLOTS = 24 * SLOTS_PER_HOUR;
/** Holes on the same line are at least this many slots apart. */
export const REST = 4;
/** Paper that must be left between two holes, in millimetres. */
export const WEB = 0.5;

export type Voice = 'temperature' | 'wind' | 'rain' | 'snow' | 'sunrise' | 'sunset' | 'midnight';

export interface Hole {
  /** Distance from midnight, in slots. */
  slot: number;
  line: number;
  voice: Voice;
}

export type Degree = 'home' | 'away' | 'back';
export type Shade = 'clear' | 'broken' | 'overcast';
export interface Chord { degree: Degree; shade: Shade; name: string }

/** What one tooth of the temperature band stands for. */
export interface Scale {
  /** °C of the lowest tooth in the band. */
  base: number;
  /** °C from one tooth to the next. */
  step: number;
}

export interface Strip {
  box: Box;
  /** Millimetres in a slot. */
  slot: number;
  holes: Hole[];
  scale: Scale;
  /** One for each three hours. */
  chords: Chord[];
}

/** Rain in an hour, in millimetres, at which each further drop is added. */
export const RAIN_STEPS: Record<3 | 4, readonly number[]> = {
  4: [0.1, 0.5, 1.5, 3, 6, 12],
  3: [0.1, 1, 3, 8],
};
/** Snow in an hour, in centimetres. */
export const SNOW_STEPS = [0.01, 0.3, 1] as const;
/** km/h at which the Beaufort scale says: leaves rustle, branches move, whole trees move, gale. */
export const WIND_STEPS = [6, 20, 39, 62] as const;

const level = (value: number, steps: readonly number[]) => steps.filter((step) => value >= step).length;

export const rainLevel = (box: Box, millimetres: number) =>
  level(millimetres, RAIN_STEPS[box.bands.rain.length as 3 | 4]);
export const snowLevel = (centimetres: number) => level(centimetres, SNOW_STEPS);
export const windLevel = (speed: number) => level(speed, WIND_STEPS);
export const shadeOf = (cloud: number): Shade => (cloud < 30 ? 'clear' : cloud <= 70 ? 'broken' : 'overcast');

/** An eight-bar waltz: out and back twice, with a half close at noon and a full close at midnight. */
const FORM: Degree[] = ['home', 'away', 'home', 'back', 'home', 'away', 'back', 'home'];

/**
 * Between a major chord and its relative minor lies one chord with the notes of both: C6 is Am7.
 * Clouds move each chord along that line.
 */
const CHORDS: Record<Degree, Record<Shade, { name: string; tones: string }>> = {
  home: { clear: { name: 'C', tones: 'C E G' }, broken: { name: 'C6', tones: 'C E G A' }, overcast: { name: 'Am', tones: 'A C E' } },
  away: { clear: { name: 'F', tones: 'F A C' }, broken: { name: 'F6', tones: 'F A C D' }, overcast: { name: 'Dm', tones: 'D F A' } },
  back: { clear: { name: 'G', tones: 'G B D' }, broken: { name: 'G6', tones: 'G B D E' }, overcast: { name: 'Em', tones: 'E G B' } },
};

/** What the left hand plays, best choice first. Notes that a box does not have are skipped. */
interface Hand { root: string[]; one: string[]; two: string[] }
const HANDS: Record<string, Hand> = {
  C: { root: ['C4'], one: ['G4', 'E4', 'C4'], two: ['E4 G4', 'C4 G4', 'C4 E4'] },
  C6: { root: ['C4'], one: ['G4', 'A4', 'E4'], two: ['E4 G4', 'E4 A4', 'C4 G4', 'C4 E4'] },
  Am: { root: ['C4 A4', 'C4 E4', 'C4'], one: ['E4', 'A4', 'C4'], two: ['E4 A4', 'C4 A4', 'C4 E4'] },
  F: { root: ['F3', 'F4', 'C4'], one: ['C4', 'A4', 'F4'], two: ['C4 A4', 'F4 A4', 'C4 F4'] },
  F6: { root: ['F3', 'F4', 'C4'], one: ['C4', 'D4', 'A4', 'F4'], two: ['C4 A4', 'D4 A4', 'D4 F4', 'C4 F4'] },
  Dm: { root: ['D4'], one: ['A4', 'F4', 'D4'], two: ['F4 A4', 'D4 A4', 'D4 F4'] },
  G: { root: ['G3', 'G4', 'D4'], one: ['D4', 'G4', 'B4'], two: ['D4 G4', 'D4 B4', 'G4 B4', 'D4 F4'] },
  G6: { root: ['G3', 'G4', 'D4'], one: ['D4', 'E4', 'G4'], two: ['D4 G4', 'E4 G4', 'E4 B4', 'D4 F4'] },
  Em: { root: ['E4'], one: ['G4', 'B4', 'E4', 'D4'], two: ['G4 B4', 'E4 G4', 'E4 B4', 'D4 G4'] },
};

/** Small, fast and the same everywhere, so a day always gives the same strip. */
export function dice(seed: string): () => number {
  let state = 2_166_136_261;
  for (let i = 0; i < seed.length; i++) state = Math.imul(state ^ seed.charCodeAt(i), 16_777_619);
  return () => {
    state = (state + 0x6d2b79f5) | 0;
    let t = Math.imul(state ^ (state >>> 15), 1 | state);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4_294_967_296;
  };
}

/** The finest scale that keeps the whole day, and what is usual for the season, on the band. */
export function chooseScale(temperatures: number[], usual: number | null, teeth: number): Scale {
  const low = Math.min(...temperatures);
  const high = Math.max(...temperatures);
  const centre = usual ?? (low + high) / 2;
  const span = teeth - 1;
  for (const step of [1, 1.5, 2, 2.5, 3, 4, 5, 6, 8, 10, 15, 20, 30]) {
    const grid = step >= 3 ? step / 2 : 0.5;
    // Usual weather sits in the middle of the band; move it only as far as the day needs.
    const lowest = Math.max(high, centre) - span * step;
    const highest = Math.min(low, centre);
    if (lowest > highest) continue;
    const wanted = centre - (span / 2) * step;
    const first = Math.ceil(lowest / grid) * grid;
    const last = Math.floor(highest / grid) * grid;
    if (first > last) continue;
    return { step, base: Math.min(last, Math.max(first, Math.round(wanted / grid) * grid)) };
  }
  throw new Error('No scale fits these temperatures');
}

export function arrange(day: Day, box: Box, restMillimetres = 8): Strip {
  const slot = restMillimetres / REST;
  const holes: Hole[] = [];
  const nameOf = (line: number) => box.teeth[line]!.name;
  const lineOf = new Map(box.teeth.map((tooth) => [tooth.name, tooth.line]));
  const letter = (line: number) => nameOf(line).replace(/\d/, '');

  /** Whether the paper has room for a hole. */
  const fits = (at: number, line: number, others: Hole[] = holes) => others.every((other) => {
    const slots = Math.abs(other.slot - at);
    if (other.line === line) return slots >= REST;
    const across = (other.line - line) * box.pitch;
    return Math.hypot(slots * slot, across) >= box.hole + WEB;
  });
  const punch = (at: number, line: number, voice: Voice) => { holes.push({ slot: at, line, voice }); };

  const chords = FORM.map((degree, bar): Chord => {
    const hours = day.hours.slice(bar * 3, bar * 3 + 3);
    const shade = shadeOf(hours.reduce((sum, hour) => sum + hour.cloud, 0) / hours.length);
    return { degree, shade, name: CHORDS[degree][shade].name };
  });
  const tonesAt = (at: number) => {
    const chord = chords[Math.min(7, Math.floor(at / SLOTS_PER_HOUR / 3))]!;
    return CHORDS[chord.degree][chord.shade].tones.split(' ');
  };

  // The sun goes first: everything else makes room for it.
  const band = box.bands.temperature;
  for (const [times, voice] of [[day.sunrise, 'sunrise'], [day.sunset, 'sunset']] as const) {
    for (const hour of times) {
      const middle = hour * SLOTS_PER_HOUR;
      const run = band.filter((line) => tonesAt(middle).includes(letter(line))).slice(0, 5);
      if (voice === 'sunset') run.reverse();
      run.forEach((line, i) => {
        const at = middle + (i - (run.length - 1) / 2) * 1.5;
        if (at >= 0 && at <= DAY_SLOTS - 2 && fits(at, line)) punch(at, line, voice);
      });
    }
  }

  const temperatures = [...day.hours.map((hour) => hour.temperature), day.midnight];
  const scale = chooseScale(temperatures, day.usual, band.length);
  melody(temperatures, scale);

  // The left hand.
  day.hours.forEach((hour, h) => {
    const hand = HANDS[chords[Math.floor(h / 3)]!.name]!;
    const force = windLevel(hour.wind);
    const beat = h % 3;
    const at = h * SLOTS_PER_HOUR;
    if (beat === 0) play(hand.root, at, 0);
    else if (force >= 2) play(hand.two, at, beat - 1);
    else if (force === 1) play(hand.one, at, beat - 1);
    if (force >= 4) play(hand.two, at + REST, beat);
    else if (force === 3) play(hand.one, at + REST, beat);
  });

  // The last beat of midnight closes the tune.
  const last = HANDS[chords[7]!.name]!;
  play([...last.two.map((pair) => `${last.root[0]!.split(' ')[0]} ${pair}`), ...last.two, ...last.root], DAY_SLOTS, 0, 'midnight');

  snow();
  rain();
  holes.sort((a, b) => a.slot - b.slot || a.line - b.line);
  return { box, slot, holes, scale, chords };

  /** Punches the first group of notes that the box has and the paper has room for. */
  function play(choices: string[], at: number, turn: number, voice: Voice = 'wind') {
    const order = [...choices.slice(turn), ...choices.slice(0, turn)];
    for (const shift of [0, 1, -1]) {
      if (at + shift < 0) continue;
      for (const choice of order) {
        const lines = [...new Set(choice.split(' '))].map((name) => lineOf.get(name));
        if (lines.some((line) => line === undefined)) continue;
        const added: Hole[] = [];
        for (const line of lines as number[]) {
          if (fits(at + shift, line) && fits(at + shift, line, added)) added.push({ slot: at + shift, line, voice });
        }
        if (added.length === lines.length) { holes.push(...added); return; }
      }
    }
    throw new Error(`No room for the left hand at slot ${at}`);
  }

  /**
   * The melody follows the thermometer. Hours that hold steady hold their note, and quick changes
   * get a note in between. Among the teeth no more than one step from the true temperature, a
   * shortest path picks the ones that sing best.
   */
  function melody(degrees: number[], { base, step }: Scale) {
    const target = degrees.map((value) => (value - base) / step);
    const notes: { slot: number; target: number }[] = [];
    for (let h = 0; h <= 24; h++) {
      const previous = notes.at(-1);
      if (h % 3 === 0 || !previous || Math.abs(target[h]! - previous.target) >= 0.6) {
        notes.push({ slot: h * SLOTS_PER_HOUR, target: target[h]! });
      }
      if (h < 24 && Math.abs(target[h + 1]! - target[h]!) >= 1.3) {
        notes.push({ slot: h * SLOTS_PER_HOUR + REST, target: (target[h]! + target[h + 1]!) / 2 });
      }
    }

    const reach = (note: { slot: number; target: number }) =>
      band.map((_, tooth) => tooth).filter((tooth) => Math.abs(tooth - note.target) <= 1 + 1e-9);
    // Where a sunrise or a sunset leaves the melody no tooth, it gives up a note.
    for (const note of notes) {
      if (reach(note).some((tooth) => fits(note.slot, band[tooth]!))) continue;
      const line = band[Math.min(band.length - 1, Math.max(0, Math.round(note.target)))]!;
      for (let i = holes.length - 1; i >= 0; i--) if (!fits(note.slot, line, [holes[i]!])) holes.splice(i, 1);
    }

    interface Step { tooth: number; cost: number; from: number }
    const table: Step[][] = [];
    notes.forEach((note, i) => {
      const tones = tonesAt(note.slot);
      const free = reach(note).filter((tooth) => fits(note.slot, band[tooth]!));
      const row = free.map((tooth): Step => {
        const inChord = tones.includes(letter(band[tooth]!));
        const beat = note.slot % SLOTS_PER_HOUR !== 0 ? 'between' : (note.slot / SLOTS_PER_HOUR) % 3 === 0 ? 'first' : 'other';
        const closing = note.slot === DAY_SLOTS;
        const own = 1.2 * (tooth - note.target) ** 2
          + (inChord ? 0 : closing ? 4 : beat === 'first' ? 1.6 : beat === 'other' ? 0.5 : 0.1);
        if (i === 0) return { tooth, cost: own, from: -1 };
        let best: Step = { tooth, cost: Infinity, from: -1 };
        table[i - 1]!.forEach((before, from) => {
          const move = tooth - before.tooth;
          const leap = Math.abs(move);
          const drift = note.target - notes[i - 1]!.target;
          const wasInChord = tonesAt(notes[i - 1]!.slot).includes(letter(band[before.tooth]!));
          const cost = before.cost + own
            + [0.35, 0, 0.1, 0.3, 0.5][Math.min(leap, 4)]! + Math.max(0, leap - 4) * 0.4
            + (Math.abs(drift) > 0.3 && move * drift < 0 ? 1 : 0)
            + (!wasInChord && leap > 1 ? 0.6 : 0);
          if (cost < best.cost) best = { tooth, cost, from };
        });
        return best;
      });
      if (row.length === 0) throw new Error(`No tooth for the melody at slot ${note.slot}`);
      table.push(row);
    });

    let pick = table.at(-1)!.reduce((best, step, i, row) => (step.cost < row[best]!.cost ? i : best), 0);
    for (let i = table.length - 1; i >= 0; i--) {
      const chosen = table[i]![pick]!;
      punch(notes[i]!.slot, band[chosen.tooth]!, notes[i]!.slot === DAY_SLOTS ? 'midnight' : 'temperature');
      pick = chosen.from;
    }
  }

  function snow() {
    const high = box.bands.rain;
    day.hours.forEach((hour, h) => {
      // Sleet is one pair on the beat with a few drops around it.
      const amount = rainLevel(box, hour.rain) > 0 ? Math.min(1, snowLevel(hour.snow)) : snowLevel(hour.snow);
      if (amount === 0) return;
      // E and G, or F and A when the chord has them. The small box has A and C up there, and B.
      const pairs = high.length === 4
        ? [[high[0]!, high[2]!], [high[1]!, high[3]!]]
        : [[high[0]!, high[2]!], [high[1]!]];
      if (high.length === 4 && tonesAt(h * SLOTS_PER_HOUR).includes('F')) pairs.reverse();
      let turn = 0;
      for (const offset of [[], [0], [0, 4], [0, 2, 4, 6]][amount]!) {
        const at = h * SLOTS_PER_HOUR + offset;
        const options = [0, 1, -1].flatMap((shift) => [turn, 1 - turn].map((pair) => ({ at: at + shift, pair })));
        const free = options.find((option) => option.at >= 0 && pairs[option.pair]!.every((line) => fits(option.at, line)));
        if (!free) throw new Error(`No room for snow at slot ${at}`);
        for (const line of pairs[free.pair]!) punch(free.at, line, 'snow');
        // Heavy snow swaps between the two pairs, which gives each tooth time to rest.
        turn = amount === 3 ? 1 - free.pair : free.pair;
      }
    });
  }

  function rain() {
    interface Drop { offset: number; line: number }
    const random = dice(`${day.date}/${day.place.latitude.toFixed(2)}/${day.place.longitude.toFixed(2)}`);
    const high = box.bands.rain;
    const wet = day.hours.flatMap((hour, h) => {
      const falling = rainLevel(box, hour.rain);
      const drops = snowLevel(hour.snow) > 0 ? Math.min(falling, 2) : falling;
      return drops > 0 ? [{ start: h * SLOTS_PER_HOUR, drops }] : [];
    });
    const rhythm = (pattern: Drop[]) => pattern.map((drop) => drop.offset).sort((a, b) => a - b);
    if (!place(0, '')) throw new Error('No room for the rain');

    /** Fills the wet hours in order and steps back when one leaves no room for the next. */
    function place(i: number, before: string): boolean {
      const hour = wet[i];
      if (!hour) return true;
      for (const pattern of patterns(hour.start, hour.drops, before)) {
        const mark = holes.length;
        for (const drop of pattern) punch(hour.start + drop.offset, drop.line, 'rain');
        if (place(i + 1, rhythm(pattern).join())) return true;
        holes.length = mark;
      }
      return false;
    }

    /** Ways to let some drops fall in an hour, the least regular first. */
    function patterns(start: number, drops: number, before: string): Drop[][] {
      const tones = tonesAt(start);
      const open = Array.from({ length: SLOTS_PER_HOUR }, (_, offset) => high.map((line) => ({ offset, line }))).flat()
        .filter((drop) => fits(start + drop.offset, drop.line));
      const earliest = search(open, drops, []);
      if (!earliest) return [];
      const score = (pattern: Drop[]) => {
        const offsets = rhythm(pattern);
        const gaps = offsets.slice(1).map((offset, i) => offset - offsets[i]!);
        return pattern.filter((drop) => !tones.includes(letter(drop.line))).length * 0.7
          // Drops do not keep time.
          + (new Set(gaps).size < Math.min(gaps.length, 2) ? 0.8 : 0)
          + gaps.filter((gap) => gap < Math.min(2, Math.floor(SLOTS_PER_HOUR / drops))).length * 0.6
          + (offsets.join() === before ? 1 : 0)
          + (offsets.includes(0) ? 0.4 : 0)
          + random() * 0.5;
      };
      const found = Array.from({ length: 60 }, () => {
        const mixed = open.map((drop) => ({ drop, order: random() })).sort((a, b) => a.order - b.order).map((item) => item.drop);
        const pattern = search(mixed, drops, [])!;
        return { pattern, score: score(pattern) };
      }).sort((a, b) => a.score - b.score).map((item) => item.pattern);
      // The earliest pattern leaves the most room for the next hour.
      return [found[0]!, earliest, ...found.slice(1, 6)];
    }

    /** The first set of drops, in the order given, that keeps every distance. */
    function search(open: Drop[], left: number, chosen: Drop[]): Drop[] | undefined {
      if (left === 0) return chosen;
      for (let i = 0; i + left <= open.length; i++) {
        const drop = open[i]!;
        const rest = open.slice(i + 1).filter((other) => apart(drop, other));
        const done = search(rest, left - 1, [...chosen, drop]);
        if (done) return done;
      }
      return undefined;
    }

    function apart(a: Drop, b: Drop) {
      return fits(a.offset, a.line, [{ slot: b.offset, line: b.line, voice: 'rain' }]);
    }
  }
}

/** Every pair of holes that would not play or would tear the paper. An empty list is a good strip. */
export function problems(strip: Strip): string[] {
  const found: string[] = [];
  const { box, slot, holes } = strip;
  for (let i = 0; i < holes.length; i++) {
    for (let j = i + 1; j < holes.length; j++) {
      const a = holes[i]!;
      const b = holes[j]!;
      const along = Math.abs(a.slot - b.slot) * slot;
      if (a.line === b.line && along < REST * slot - 1e-9) {
        found.push(`${box.teeth[a.line]!.name} twice in ${along.toFixed(1)} mm (${a.voice}, ${b.voice}) near slot ${a.slot}`);
      } else if (a.line !== b.line && Math.hypot(along, (a.line - b.line) * box.pitch) < box.hole + WEB - 1e-9) {
        found.push(`${a.voice} and ${b.voice} holes touch near slot ${a.slot}`);
      }
    }
  }
  return found;
}

/** Reads the temperature back from the holes alone, hour by hour, the way a person would. */
export function readTemperature(strip: Strip): number[] {
  const band = strip.box.bands.temperature;
  const read: number[] = [];
  let held = NaN;
  for (let h = 0; h < 24; h++) {
    const hole = strip.holes.find((item) => item.slot === h * SLOTS_PER_HOUR && band.includes(item.line) && item.voice === 'temperature');
    if (hole) held = strip.scale.base + band.indexOf(hole.line) * strip.scale.step;
    read.push(held);
  }
  return read;
}
