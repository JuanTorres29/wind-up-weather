import { memo } from 'react';
import { DAY_SLOTS, SLOTS_PER_HOUR, type Strip } from '../engine/arrange.ts';
import { lineY } from '../engine/boxes.ts';
import type { Day } from '../engine/weather.ts';
import { clockAt, inUnit, longDate, type Unit } from '../text/words.ts';
import { trace } from './trace.ts';

/** Blank paper before midnight and after the next one, in millimetres. */
export const LEAD = 38;
export const TAIL = 70;

interface Props {
  strip: Strip;
  day: Day | null;
  /** CSS pixels in a millimetre. */
  mm: number;
  unit: Unit;
  note: string;
}

/** The paper strip at its real proportions. The holes are holes: whatever lies behind shows through. */
export const Paper = memo(function Paper({ strip, day, mm, unit, note }: Props) {
  const { box, slot, holes } = strip;
  const hour = SLOTS_PER_HOUR * slot;
  const length = LEAD + 24 * hour + TAIL;
  const px = (value: number) => value / mm;
  const x = (hours: number) => LEAD + hours * hour;
  const radius = box.hole / 2;
  const band = box.bands.temperature;
  const top = lineY(box, Math.min(...band)) - box.pitch / 2;
  const bottom = lineY(box, Math.max(...band)) + box.pitch / 2;
  const middle = (lines: number[]) => lineY(box, (Math.min(...lines) + Math.max(...lines)) / 2) + px(4.5);
  // The scale is printed again every six hours, as on the paper of a recording thermometer.
  const scales = [3, 9, 15, 21];
  // As many degrees as fit without touching.
  const every = Math.ceil(px(13) / box.pitch);
  const wide = mm >= 4;
  const sun = day ? [
    ...day.sunrise.map((at) => ({ at, text: `sunrise ${clockAt(day, at)}` })),
    ...day.sunset.map((at) => ({ at, text: `sunset ${clockAt(day, at)}` })),
  ] : [];

  return (
    <svg className="paper" width={length * mm} height={box.width * mm} viewBox={`0 0 ${length} ${box.width}`} aria-hidden="true">
      <mask id="holes" maskUnits="userSpaceOnUse" x="0" y="0" width={length} height={box.width}>
        <rect width={length} height={box.width} fill="#fff" />
        {holes.map((hole) => <circle key={`${hole.slot}/${hole.line}`} cx={LEAD + hole.slot * slot} cy={lineY(box, hole.line)} r={radius} fill="#000" />)}
      </mask>
      <g mask="url(#holes)">
        <path className="paper-sheet" d={`M${box.width * 0.16} 0H${length}V${box.width}H0Z`} />
        <rect className="paper-band" x={LEAD} y={top} width={24 * hour} height={bottom - top} />
        <path className="paper-lines" strokeWidth={px(0.7)} d={box.teeth.map((tooth) => `M${LEAD} ${lineY(box, tooth.line)}h${24 * hour}`).join('')} />
        <path className="paper-hours" strokeWidth={px(0.7)} d={Array.from({ length: 25 }, (_, h) => `M${x(h)} ${box.margin}V${box.width - box.margin}`).join('')} />
        <path className="paper-bars" strokeWidth={px(1)} d={Array.from({ length: 9 }, (_, bar) => `M${x(bar * 3)} ${box.margin - px(4)}V${box.width - box.margin + px(4)}`).join('')} />
        {day && <path className="paper-trace" strokeWidth={px(1.5)} d={trace(strip, day, (hours) => x(hours), (line) => lineY(box, line))} />}
        <g className="paper-print" fontSize={px(wide ? 11.5 : 10)}>
          {day && Array.from({ length: 9 }, (_, bar) => (
            <text key={bar} x={x(bar * 3)} y={box.margin - px(9)} textAnchor="middle">{clockAt(day, bar * 3)}</text>
          ))}
          {sun.map(({ at, text }) => <text key={text} x={x(at)} y={box.width - px(wide ? 11 : 6)} textAnchor="middle">{text}</text>)}
          {day && band.map((line, tooth) => (tooth % every === 0 ? scales.map((hours) => (
            <text key={`${line}/${hours}`} className="paper-scale" strokeWidth={px(3)} x={x(hours) + px(6)} y={lineY(box, line) + px(4)}>
              {String(Math.round(inUnit(strip.scale.base + tooth * strip.scale.step, unit))).replace('-', '−')}°
            </text>
          )) : null))}
        </g>
        {day && (
          <g className="paper-names" fontSize={px(wide ? 14 : 12)} strokeWidth={px(4)}>
            <text x={LEAD + px(wide ? 14 : 10)} y={middle(box.bands.rain)}>rain</text>
            <text x={LEAD + px(wide ? 14 : 10)} y={middle(band)}>temperature</text>
            <text x={LEAD + px(wide ? 14 : 10)} y={middle(box.bands.wind)}>wind</text>
          </g>
        )}
        <g className="paper-title" transform={`translate(${x(24) + 5 * slot + px(wide ? 28 : 18)} ${box.width / 2})`}>
          <text fontSize={px(wide ? 24 : 17)} fontWeight="700" y={px(note ? -14 : -3)}>{day ? day.place.name : 'The Moon'}</text>
          <text fontSize={px(wide ? 17 : 13)} y={px(note ? 9 : 20)}>{longDate(day ? day.date : '1969-07-20')}</text>
          {note && <text fontSize={px(wide ? 15 : 12)} y={px(36)}>{note}</text>}
        </g>
      </g>
      <path className="paper-depth" d={holes.map((hole) => {
        const cx = LEAD + hole.slot * slot;
        const cy = lineY(box, hole.line);
        return `M${cx - radius} ${cy}A${radius} ${radius} 0 0 1 ${cx + radius} ${cy}A${radius} ${radius * 0.66} 0 0 0 ${cx - radius} ${cy}Z`;
      }).join('')} />
      <title>{`${DAY_SLOTS} steps, ${holes.length} holes`}</title>
    </svg>
  );
});
