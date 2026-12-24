/**
 * The three common paper-strip music boxes.
 *
 * Sizes come from two open-source strip generators that measured them:
 * lamusica by Simon Budig (15, 20 and 30 notes) and punchline by Orsinium Labs
 * (15 notes). All lengths are in millimetres.
 */

export type BoxId = '30' | '20' | '15';

export interface Tooth {
  /** Scientific pitch name, with the lowest C of a 15-note box written as C4. */
  name: string;
  midi: number;
  /** Line on the strip, counted from the highest note. */
  line: number;
}

export interface Box {
  id: BoxId;
  label: string;
  /** Width of the paper. */
  width: number;
  /** From the edge of the paper to the first line. */
  margin: number;
  /** Between two neighbouring lines. */
  pitch: number;
  /** Diameter of a hole. */
  hole: number;
  /** From the highest tooth to the lowest. */
  teeth: Tooth[];
  /** Indexes into `teeth`, from low to high. */
  bands: { wind: number[]; temperature: number[]; rain: number[] };
}

const SEMITONE: Record<string, number> = {
  C: 0, 'C#': 1, D: 2, 'D#': 3, E: 4, F: 5, 'F#': 6, G: 7, 'G#': 8, A: 9, 'A#': 10, B: 11,
};

export function midiOf(name: string): number {
  const match = /^([A-G]#?)(\d)$/.exec(name);
  if (!match) throw new Error(`Not a note: ${name}`);
  return 12 * (Number(match[2]) + 1) + SEMITONE[match[1]!]!;
}

function build(
  id: BoxId,
  label: string,
  size: Pick<Box, 'width' | 'margin' | 'pitch' | 'hole'>,
  lowToHigh: string,
  bands: { wind: string; temperature: string; rain: string },
): Box {
  const names = lowToHigh.split(' ').reverse();
  const teeth = names.map((name, line) => ({ name, midi: midiOf(name), line }));
  const find = (list: string) => list.split(' ').map((name) => {
    const line = names.indexOf(name);
    if (line < 0) throw new Error(`${name} is not on the ${label} box`);
    return line;
  });
  return {
    id, label, ...size, teeth,
    bands: { wind: find(bands.wind), temperature: find(bands.temperature), rain: find(bands.rain) },
  };
}

export const BOXES: Record<BoxId, Box> = {
  30: build(
    '30', '30 notes', { width: 70, margin: 6, pitch: 2, hole: 1.8 },
    'F3 G3 C4 D4 E4 F4 G4 A4 A#4 B4 C5 C#5 D5 D#5 E5 F5 F#5 G5 G#5 A5 A#5 B5 C6 C#6 D6 D#6 E6 F6 G6 A6',
    { wind: 'F3 G3 C4 D4 E4 F4 G4 A4', temperature: 'B4 C5 D5 E5 F5 G5 A5 B5 C6 D6', rain: 'E6 F6 G6 A6' },
  ),
  20: build(
    '20', '20 notes', { width: 70, margin: 6.5, pitch: 3, hole: 2.4 },
    'C4 D4 E4 F4 G4 A4 B4 C5 D5 E5 F5 G5 A5 B5 C6 D6 E6 F6 G6 A6',
    { wind: 'C4 D4 E4 F4 G4 A4', temperature: 'B4 C5 D5 E5 F5 G5 A5 B5 C6 D6', rain: 'E6 F6 G6 A6' },
  ),
  15: build(
    '15', '15 notes', { width: 41, margin: 6, pitch: 2, hole: 1.8 },
    'C4 D4 E4 F4 G4 A4 B4 C5 D5 E5 F5 G5 A5 B5 C6',
    { wind: 'C4 D4 E4 F4 G4', temperature: 'A4 B4 C5 D5 E5 F5 G5', rain: 'A5 B5 C6' },
  ),
};

/** Distance from the top edge of the paper to the centre of a line. */
export function lineY(box: Box, line: number): number {
  return box.margin + line * box.pitch;
}
