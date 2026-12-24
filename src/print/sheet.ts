/** Lays the strip out on printed sheets, in millimetres from the top left corner, with y going down. */

import { DAY_SLOTS, SLOTS_PER_HOUR, type Strip } from '../engine/arrange.ts';
import { lineY, type Box } from '../engine/boxes.ts';
import type { Day } from '../engine/weather.ts';
import { clockAt, longDate } from '../text/words.ts';
import { trace } from '../ui/trace.ts';

export type Tone = 'ink' | 'chart' | 'faint' | 'cut' | 'tint' | 'white';
export interface PathMark { kind: 'path'; d: string; stroke?: Tone; fill?: Tone; width?: number }
export interface TextMark { kind: 'text'; x: number; y: number; size: number; text: string; tone: Tone; bold?: boolean; anchor?: 'start' | 'middle' | 'end' }
export type Mark = PathMark | TextMark;
export interface Sheet { width: number; height: number; marks: Mark[] }

/** Landscape. */
export const PAPERS = { A4: [297, 210], Letter: [279.4, 215.9] } as const;
export type PaperName = keyof typeof PAPERS;

/** Most printers leave this much blank. */
const EDGE = 8;
/** Blank strip before midnight, to grip and to feed, and after it, for the title. */
export const HEAD = 42;
export const FOOT = 52;
/** Where one piece lies under the other. */
export const TAB = 10;
const GAP = 7;
const FOOTER = 15;

const n = (value: number) => Number(value.toFixed(3));
const line = (x1: number, y1: number, x2: number, y2: number) => `M${n(x1)} ${n(y1)}L${n(x2)} ${n(y2)}`;
const circle = (x: number, y: number, r: number) =>
  `M${n(x - r)} ${n(y)}A${r} ${r} 0 1 0 ${n(x + r)} ${n(y)}A${r} ${r} 0 1 0 ${n(x - r)} ${n(y)}Z`;
const outline = (points: [number, number][]) => `${points.map(([x, y], i) => `${i ? 'L' : 'M'}${n(x)} ${n(y)}`).join('')}Z`;

export interface Piece { from: number; to: number }

/** Cuts a long strip into pieces that fit the sheet, never through a hole or close to one. */
export function pieces(length: number, room: number, holes: number[], clear: number): Piece[] {
  const found: Piece[] = [];
  let from = 0;
  while (length - from > room) {
    let cut = from + room;
    while (holes.some((hole) => Math.abs(hole - cut) < clear) && cut > from + room / 2) cut -= 0.5;
    found.push({ from, to: cut });
    from = cut - TAB;
  }
  found.push({ from, to: length });
  return found;
}

/** The first end is cut at a slant, which finds its way into the box more easily. */
const slant = (box: Box) => box.width * 0.25;
const entry = (box: Box, left: number, top: number): Mark => (
  { kind: 'text', x: left + slant(box) * 0.14 + 3, y: top + box.width * 0.88, size: 3.2, text: 'This end first', tone: 'ink', bold: true });

function stripPiece(strip: Strip, day: Day, note: string, piece: Piece, index: number, count: number, left: number, top: number): Mark[] {
  const { box, slot, holes } = strip;
  const hour = SLOTS_PER_HOUR * slot;
  const x = (at: number) => left + at - piece.from;
  const at = (hours: number) => HEAD + hours * hour;
  const inside = (value: number, slack = 0) => value >= piece.from - slack && value <= piece.to + slack;
  const right = x(piece.to);
  const start = Math.max(piece.from, HEAD);
  const end = Math.min(piece.to, at(24));
  const first = index === 0;
  const marks: Mark[] = [];
  const path = (d: string, rest: Omit<PathMark, 'kind' | 'd'>) => { if (d) marks.push({ kind: 'path', d, ...rest }); };

  if (end > start) path(box.teeth.map((tooth) => line(x(start), top + lineY(box, tooth.line), x(end), top + lineY(box, tooth.line))).join(''), { stroke: 'faint', width: 0.12 });
  const bars = Array.from({ length: 25 }, (_, h) => h).filter((h) => inside(at(h)));
  path(bars.filter((h) => h % 3 === 0).map((h) => line(x(at(h)), top + box.margin - 1, x(at(h)), top + box.width - box.margin + 1)).join(''), { stroke: 'chart', width: 0.16 });
  path(bars.filter((h) => h % 3 !== 0).map((h) => line(x(at(h)), top + box.margin, x(at(h)), top + box.width - box.margin)).join(''), { stroke: 'faint', width: 0.12 });
  for (const h of bars.filter((value) => value % 3 === 0 && inside(at(value), -7))) {
    marks.push({ kind: 'text', x: x(at(h)), y: top + box.margin - 1.9, size: 2.5, text: clockAt(day, h), tone: 'chart', anchor: 'middle' });
  }
  // Only the part of the pen line that is on this piece.
  const pen = trace(strip, day, (hours) => x(at(hours)), (row) => top + lineY(box, row));
  marks.push(...clip(pen, x(start), x(end)));

  const radius = box.hole / 2;
  const mine = holes.map((hole) => ({ at: HEAD + hole.slot * slot, y: top + lineY(box, hole.line) }))
    // Holes under the tab are printed on the piece that lies on top.
    .filter((hole) => hole.at >= piece.from + (first ? 0 : TAB) && hole.at <= piece.to);
  path(mine.map((hole) => circle(x(hole.at), hole.y, radius)).join(''), { stroke: 'ink', fill: 'white', width: 0.16 });
  path(mine.map((hole) => circle(x(hole.at), hole.y, 0.22)).join(''), { fill: 'ink' });

  if (first) {
    path(outline([[left + slant(box), top], [right, top], [right, top + box.width], [left, top + box.width]]), { stroke: 'cut', width: 0.2 });
    marks.push(entry(box, left, top));
  } else {
    path(outline([[left, top], [right, top], [right, top + box.width], [left, top + box.width]]), { stroke: 'cut', width: 0.2 });
    path(line(left + TAB, top, left + TAB, top + box.width), { stroke: 'cut', width: 0.2 });
    const stripes = Math.floor(box.width / 4);
    path(Array.from({ length: stripes }, (_, i) => line(left, top + (i + 1) * 4, left + TAB, top + i * 4)).join(''), { stroke: 'faint', width: 0.2 });
    marks.push({ kind: 'text', x: left + TAB / 2, y: top + box.width - 1.6, size: 2.3, text: `glue ${index}`, tone: 'cut', anchor: 'middle' });
  }
  if (index < count - 1) marks.push({ kind: 'text', x: right - TAB / 2, y: top + box.width - 1.6, size: 2.3, text: `glue ${index + 1}`, tone: 'cut', anchor: 'middle' });
  if (index === count - 1) {
    const title = x(at(24) + 7);
    const middle = top + box.width / 2;
    marks.push(
      { kind: 'text', x: title, y: middle - 3, size: fitted(day.place.name, 5.4, FOOT - 10), text: day.place.name, tone: 'ink', bold: true },
      { kind: 'text', x: title, y: middle + 2.6, size: 3.8, text: longDate(day.date), tone: 'ink' },
    );
    wrap(note, 27).forEach((row, i) => marks.push({ kind: 'text', x: title, y: middle + 8.4 + i * 4.3, size: 3.3, text: row, tone: 'ink' }));
  }
  return marks;
}

/** Shrinks a long name until it fits. Letters are about half as wide as they are tall. */
const fitted = (text: string, size: number, room: number) => Math.min(size, room / (Math.max(1, text.length) * 0.56));

export function wrap(text: string, width: number): string[] {
  const rows: string[] = [];
  for (const word of text.split(/\s+/).filter(Boolean)) {
    const last = rows.at(-1);
    if (last !== undefined && last.length + word.length < width) rows[rows.length - 1] = `${last} ${word}`;
    else rows.push(word.length > width ? `${word.slice(0, width - 1)}…` : word);
  }
  return rows;
}

/** Keeps the segments of a cubic path that lie between two limits. The path moves only to the right. */
function clip(d: string, low: number, high: number): Mark[] {
  const numbers = (d.match(/-?\d+(?:\.\d+)?/g) ?? []).map(Number);
  let [px, py] = [numbers[0]!, numbers[1]!];
  let made = '';
  let open = false;
  for (let i = 2; i + 5 < numbers.length; i += 6) {
    const [ax, ay, bx, by, x, y] = numbers.slice(i, i + 6) as [number, number, number, number, number, number];
    // Short straight steps can stop exactly at the limit.
    for (let k = 1; k <= 8; k++) {
      const t = k / 8;
      const point = (p0: number, p1: number, p2: number, p3: number) => (1 - t) ** 3 * p0 + 3 * (1 - t) ** 2 * t * p1 + 3 * (1 - t) * t * t * p2 + t ** 3 * p3;
      const qx = point(px, ax, bx, x);
      const qy = point(py, ay, by, y);
      if (qx >= low - 0.01 && qx <= high + 0.01) {
        made += `${open ? 'L' : 'M'}${n(qx)} ${n(qy)}`;
        open = true;
      }
    }
    [px, py] = [x, y];
  }
  return made ? [{ kind: 'path', d: made, stroke: 'ink', width: 0.18 }] : [];
}

/** A scale that must go up, then one tooth plucked closer and closer. */
function testStrip(box: Box, left: number, top: number): { marks: Mark[]; holes: { x: number; line: number }[]; length: number } {
  const marks: Mark[] = [];
  const names = ['C4', 'D4', 'E4', 'F4', 'G4', 'A4', 'B4', 'C5'];
  const lineOf = (name: string) => box.teeth.find((tooth) => tooth.name === name)!.line;
  const holes = names.map((name, i) => ({ x: HEAD + i * 9, line: lineOf(name) }));
  const spaces = [10, 9, 8, 7, 6, 5];
  let at = HEAD + names.length * 9 + 9;
  const repeated: { x: number; space: number }[] = [];
  holes.push({ x: at, line: lineOf('G4') });
  for (const space of spaces) { at += space; holes.push({ x: at, line: lineOf('G4') }); repeated.push({ x: at - space / 2, space }); }
  const length = at + 18;
  marks.push(
    { kind: 'path', d: box.teeth.map((tooth) => line(left + HEAD - 5, top + lineY(box, tooth.line), left + length - 5, top + lineY(box, tooth.line))).join(''), stroke: 'faint', width: 0.12 },
    { kind: 'path', d: holes.map((hole) => circle(left + hole.x, top + lineY(box, hole.line), box.hole / 2)).join(''), stroke: 'ink', fill: 'white', width: 0.16 },
    { kind: 'path', d: holes.map((hole) => circle(left + hole.x, top + lineY(box, hole.line), 0.22)).join(''), fill: 'ink' },
    { kind: 'path', d: outline([[left + slant(box), top], [left + length, top], [left + length, top + box.width], [left, top + box.width]]), stroke: 'cut', width: 0.2 },
    entry(box, left, top),
    ...repeated.map(({ x, space }): Mark => ({ kind: 'text', x: left + x, y: top + lineY(box, lineOf('G4')) + 5, size: 2.4, text: String(space), tone: 'chart', anchor: 'middle' })),
  );
  return { marks, holes, length };
}

export interface Layout { sheets: Sheet[]; pieces: Piece[]; length: number }

export function layout(strip: Strip, day: Day, note: string, paper: PaperName): Layout {
  const [width, height] = PAPERS[paper];
  const { box, slot } = strip;
  const length = HEAD + DAY_SLOTS * slot + FOOT;
  const cut = pieces(length, width - 2 * EDGE, strip.holes.map((hole) => HEAD + hole.slot * slot), box.hole / 2 + 1);
  const rows = Math.floor((height - 2 * EDGE - FOOTER + GAP) / (box.width + GAP));
  const count = Math.ceil(cut.length / rows) + 1;
  const sheets = Array.from({ length: count - 1 }, (_, s): Sheet => ({
    width, height,
    marks: [
      ...cut.slice(s * rows, (s + 1) * rows).flatMap((piece, i) =>
        stripPiece(strip, day, note, piece, s * rows + i, cut.length, EDGE, EDGE + i * (box.width + GAP))),
      ...footer(`${day.place.name}, ${longDate(day.date)}. Strip for a box of ${box.label}, sheet ${s + 1} of ${count}.`),
    ],
  }));

  const test = testStrip(box, EDGE, EDGE);
  const under = EDGE + box.width + 12;
  const steps = [
    'Print at 100 % on thin card, 160 to 200 g. The ruler below must measure 50 mm.',
    'Punch and play the test strip first. You should hear a scale going up. If it goes down, turn the strip over.',
    'Then one note comes back faster and faster, after 10, 9, 8, 7, 6 and 5 mm. If it stops sounding, choose a longer distance on the page and print again.',
    'Cut out the pieces of the day. Lay each one over the striped end of the next, line on line, and glue them before you punch.',
    'Punch every circle, feed the slanted end into the box and turn.',
  ];
  const notes: Mark[] = [{ kind: 'text', x: EDGE, y: under, size: 6, text: 'Test strip, and what to do', tone: 'ink', bold: true }];
  let y = under + 8;
  steps.forEach((step, i) => {
    notes.push({ kind: 'text', x: EDGE, y, size: 3.9, text: `${i + 1}.`, tone: 'chart', bold: true });
    for (const row of wrap(step, 118)) { notes.push({ kind: 'text', x: EDGE + 7, y, size: 3.9, text: row, tone: 'ink' }); y += 5.4; }
    y += 1.6;
  });
  sheets.push({ width, height, marks: [...test.marks, ...notes, ...footer(`Test strip for a box of ${box.label}, sheet ${count} of ${count}.`)] });
  return { sheets, pieces: cut, length };

  function footer(text: string): Mark[] {
    const base = height - EDGE - 3;
    const from = width - EDGE - 50;
    return [
      { kind: 'text', x: EDGE, y: base, size: 3.3, text, tone: 'cut' },
      { kind: 'path', d: line(from, base, from + 50, base) + Array.from({ length: 6 }, (_, i) => line(from + i * 10, base - (i % 5 === 0 ? 3 : 1.8), from + i * 10, base)).join(''), stroke: 'ink', width: 0.25 },
      { kind: 'text', x: from - 3, y: base, size: 3.3, text: '50 mm', tone: 'ink', anchor: 'end' },
    ];
  }
}

const COLOURS: Record<Tone, string> = { ink: '#17204a', chart: '#b81c3a', faint: '#eeb3bf', cut: '#7a849f', tint: '#fbf1f3', white: '#ffffff' };
export const colour = (tone: Tone) => COLOURS[tone];

const escape = (text: string) => text.replace(/[&<>"]/g, (letter) => `&#${letter.charCodeAt(0)};`);

/** One outline and one circle for each hole, at true size, for a cutting machine. */
export function cutFile(strip: Strip, title: string): string {
  const { box, slot, holes } = strip;
  const length = HEAD + DAY_SLOTS * slot + FOOT;
  return [
    `<svg xmlns="http://www.w3.org/2000/svg" width="${n(length)}mm" height="${box.width}mm" viewBox="0 0 ${n(length)} ${box.width}" fill="none" stroke="#f00" stroke-width="0.1">`,
    `<title>${escape(title)}</title>`,
    `<path d="${outline([[slant(box), 0], [length, 0], [length, box.width], [0, box.width]])}"/>`,
    ...holes.map((hole) => `<circle cx="${n(HEAD + hole.slot * slot)}" cy="${n(lineY(box, hole.line))}" r="${box.hole / 2}"/>`),
    '</svg>', '',
  ].join('\n');
}
