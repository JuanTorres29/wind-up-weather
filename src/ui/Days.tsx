import { useEffect, useRef } from 'react';
import { EXAMPLES } from '../data/days.ts';
import { MOON, toLink } from '../data/link.ts';
import type { Day } from '../engine/weather.ts';
import { longDate } from '../text/words.ts';
import { prefersStill, useWidth } from './hooks.ts';
import { paintSky } from './sky.ts';

/** Days to start with, one sky under the other, with the hours in line. */
export function Days({ days, shown, onPick }: { days: Day[]; shown: Day | null; onPick(): void }) {
  const pick = (current: boolean) => () => {
    if (!current) onPick();
    window.scrollTo({ top: 0, behavior: prefersStill() ? 'auto' : 'smooth' });
  };
  return (
    <section className="part" aria-labelledby="days">
      <h2 id="days">Days worth hearing</h2>
      <p className="lead">Each band is one sky from midnight to midnight, painted from the hours of that day.</p>
      <ul className="days">
        {days.map((day, i) => (
          <li key={day.date + day.place.name}>
            <a href={toLink({ place: day.place, date: day.date, note: '' })} aria-current={shown === day || undefined} onClick={pick(shown === day)}>
              <span className="days-name"><b>{day.place.name}</b> {longDate(day.date)}</span>
              <Ribbon day={day} />
              <span className="days-story">{EXAMPLES[i]!.story}</span>
            </a>
          </li>
        ))}
        <li>
          <a href={MOON} aria-current={shown === null || undefined} onClick={pick(shown === null)}>
            <span className="days-name"><b>The Moon</b> 20 July 1969</span>
            <Ribbon day={null} />
            <span className="days-story">No air, no weather, no tune. The strip comes out blank.</span>
          </a>
        </li>
      </ul>
    </section>
  );
}

function Ribbon({ day }: { day: Day | null }) {
  const canvas = useRef<HTMLCanvasElement>(null);
  const width = useWidth(canvas);
  useEffect(() => {
    if (!width || !canvas.current) return;
    paintSky(canvas.current, day, { width, height: canvas.current.clientHeight, from: 0, hour: width / 24 });
  }, [day, width]);
  return <canvas className="ribbon" ref={canvas} aria-hidden="true" />;
}
