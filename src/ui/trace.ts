import type { Strip } from '../engine/arrange.ts';
import type { Day } from '../engine/weather.ts';

/** The true temperature as a pen line, smooth but never above or below the readings it joins. */
export function trace(strip: Strip, day: Day, x: (hours: number) => number, y: (line: number) => number): string {
  const points = [...day.hours.map((hour) => hour.temperature), day.midnight]
    .map((value, h) => [x(h), height(strip, value, y)] as const);
  const slope = points.map((point, i) => {
    const before = points[i - 1];
    const after = points[i + 1];
    if (!before || !after) return 0;
    const left = point[1] - before[1];
    const right = after[1] - point[1];
    return left * right <= 0 ? 0 : (2 * left * right) / (left + right);
  });
  const wide = (points[1]![0] - points[0]![0]) / 3;
  return points.map(([px, py], i) => {
    if (i === 0) return `M${px.toFixed(2)} ${py.toFixed(2)}`;
    const [bx, by] = points[i - 1]!;
    return `C${(bx + wide).toFixed(2)} ${(by + slope[i - 1]! / 3).toFixed(2)} ${(px - wide).toFixed(2)} ${(py - slope[i]! / 3).toFixed(2)} ${px.toFixed(2)} ${py.toFixed(2)}`;
  }).join('');
}

/** Where a temperature lies on the band. Teeth are not evenly spaced: the melody skips the black keys. */
export function height({ box, scale }: Strip, celsius: number, y: (line: number) => number): number {
  const band = box.bands.temperature;
  const tooth = (celsius - scale.base) / scale.step;
  const low = Math.max(0, Math.min(band.length - 2, Math.floor(tooth)));
  const from = y(band[low]!);
  return from + (tooth - low) * (y(band[low + 1]!) - from);
}
