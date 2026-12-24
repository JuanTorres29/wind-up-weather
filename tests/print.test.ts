/// <reference types="node" />
import { readFileSync } from 'node:fs';
import { PDFDocument } from 'pdf-lib';
import { describe, expect, it } from 'vitest';
import { EXAMPLES } from '../src/data/days.ts';
import saved from '../src/data/examples.json' with { type: 'json' };
import { arrange } from '../src/engine/arrange.ts';
import { BOXES, lineY, type BoxId } from '../src/engine/boxes.ts';
import type { Day } from '../src/engine/weather.ts';
import { pdf } from '../src/print/pdf.ts';
import { cutFile, HEAD, layout, PAPERS, TAB, type PaperName } from '../src/print/sheet.ts';
import { height } from '../src/ui/trace.ts';

const days = EXAMPLES.map(({ id, place, date }) => ({ place, date, ...(saved as unknown as Record<string, Omit<Day, 'place' | 'date'>>)[id]! }));
const cases = days.flatMap((day) => (['30', '20', '15'] as BoxId[]).flatMap((box) => (['A4', 'Letter'] as PaperName[]).flatMap((paper) =>
  [6, 8, 12].map((rest) => ({ day, box, paper, rest })))));

describe('the pen line', () => {
  it('passes within a tooth of every note of the melody', () => {
    for (const { day, box } of cases) {
      const strip = arrange(day, BOXES[box]);
      for (const hole of strip.holes) {
        if (hole.voice !== 'temperature' || hole.slot % 8 !== 0) continue;
        // Two lines are the widest step on the band: a tooth with a black key beside it.
        expect(Math.abs(height(strip, day.hours[hole.slot / 8]!.temperature, (line) => line) - hole.line)).toBeLessThanOrEqual(2 + 1e-9);
      }
    }
  });
});

describe('the printed strip', () => {
  it('fits the sheet, joins up and never cuts a hole', () => {
    for (const { day, box, paper, rest } of cases) {
      const strip = arrange(day, BOXES[box], rest);
      const { pieces, length } = layout(strip, day, '', paper);
      const room = PAPERS[paper][0] - 16;
      expect(pieces[0]!.from).toBe(0);
      expect(pieces.at(-1)!.to).toBeCloseTo(length);
      pieces.forEach((piece, i) => {
        expect(piece.to - piece.from).toBeLessThanOrEqual(room + 1e-9);
        if (i > 0) expect(piece.from).toBeCloseTo(pieces[i - 1]!.to - TAB);
      });
      const radius = strip.box.hole / 2;
      for (const cut of pieces.slice(0, -1).map((piece) => piece.to)) {
        for (const hole of strip.holes) expect(Math.abs(HEAD + hole.slot * strip.slot - cut)).toBeGreaterThan(radius + 0.4);
      }
    }
  });

  it('prints every hole once, on the sheet', () => {
    for (const { day, box, paper, rest } of cases) {
      const strip = arrange(day, BOXES[box], rest);
      const { sheets } = layout(strip, day, 'For Ana, the day you were born', paper);
      let holes = 0;
      for (const { width, height, marks } of sheets.slice(0, -1)) {
        for (const mark of marks) {
          const numbers = mark.kind === 'text' ? [] : [...mark.d.matchAll(/[ML](-?[\d.]+) (-?[\d.]+)/g)].map((found) => [Number(found[1]), Number(found[2])] as const);
          for (const [x, y] of numbers) {
            expect(x).toBeGreaterThan(7);
            expect(x).toBeLessThan(width - 7);
            expect(y).toBeGreaterThan(7);
            expect(y).toBeLessThan(height - 7);
          }
          if (mark.kind === 'path' && mark.fill === 'white') holes += numbers.length;
        }
      }
      expect(holes).toBe(strip.holes.length);
    }
  });

  it('gives a cutting machine the same holes', () => {
    const strip = arrange(days[0]!, BOXES['30']);
    const circles = [...cutFile(strip, 'A <strip> & more').matchAll(/cx="([\d.]+)" cy="([\d.]+)"/g)];
    expect(circles.map(([, x, y]) => [Number(x), Number(y)])).toEqual(strip.holes.map((hole) => [HEAD + hole.slot * strip.slot, lineY(strip.box, hole.line)]));
    expect(cutFile(strip, 'A <strip>')).not.toContain('<strip>');
  });

  it('makes a PDF at true size', async () => {
    const fonts = { regular: readFileSync('src/assets/national-park-regular.ttf'), bold: readFileSync('src/assets/national-park-bold.ttf') };
    const strip = arrange(days[0]!, BOXES['30']);
    const file = await PDFDocument.load(await pdf(layout(strip, days[0]!, 'For Ana', 'A4').sheets, 'Bethel', fonts));
    expect(file.getPageCount()).toBe(2);
    expect(file.getPage(0).getWidth() * 25.4 / 72).toBeCloseTo(297, 3);
    expect(file.getTitle()).toBe('Bethel');
  });
});
