import type { Strip } from '../engine/arrange.ts';
import type { Day } from '../engine/weather.ts';
import { clockAt, degrees, longDate, rainInUnit, snowInUnit, windInUnit, type Unit } from '../text/words.ts';

/** Everything the strip was made from, for checking it or for reading it without the picture. */
export function Numbers({ day, strip, unit }: { day: Day; strip: Strip; unit: Unit }) {
  const snowed = day.hours.some((hour) => hour.snow >= 0.01);
  return (
    <details className="numbers">
      <summary>The day in numbers, hour by hour</summary>
      <div className="numbers-frame" tabIndex={0} role="region" aria-label="Hour by hour">
        <table>
          <caption>{day.place.name}, {longDate(day.date)}</caption>
          <thead><tr><th scope="col">Hour</th><th scope="col">Temperature</th><th scope="col">Rain</th>{snowed && <th scope="col">Snow</th>}<th scope="col">Wind</th><th scope="col">Cloud</th><th scope="col">Chord</th></tr></thead>
          <tbody>
            {day.hours.map((hour, h) => (
              <tr key={h}>
                <th scope="row">{clockAt(day, h)}</th>
                <td>{degrees(hour.temperature, unit)}</td>
                <td>{hour.rain >= 0.1 ? rainInUnit(hour.rain, unit) : '–'}</td>
                {snowed && <td>{hour.snow >= 0.01 ? snowInUnit(hour.snow, unit) : '–'}</td>}
                <td>{windInUnit(hour.wind, unit)}</td>
                <td>{Math.round(hour.cloud)} %</td>
                <td>{strip.chords[Math.floor(h / 3)]!.name}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </details>
  );
}
