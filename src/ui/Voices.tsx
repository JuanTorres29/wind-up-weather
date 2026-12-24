import { useEffect, useMemo, useRef, useState, type ReactNode } from 'react';
import { EASY_TEMPO, slotsPerSecond, speaker } from '../audio/player.ts';
import { DAY_SLOTS, windLevel, type Strip, type Voice } from '../engine/arrange.ts';
import type { Day } from '../engine/weather.ts';
import { clockAt, type Unit } from '../text/words.ts';
import { takeTurn, useWidth } from './hooks.ts';
import { Movement } from './movement.ts';
import { trace } from './trace.ts';

interface Props { strip: Strip; day: Day; unit: Unit }

/** Four small copies of the strip, each with one voice on it. */
export function Voices({ strip, day, unit }: Props) {
  const step = Math.round((unit === 'C' ? strip.scale.step : strip.scale.step * 1.8) * 10) / 10;
  const shades = new Set(strip.chords.map((chord) => chord.shade));
  const skies = shades.size === 1
    ? { clear: 'This day was clear from end to end.', broken: 'This day sat in between from end to end.', overcast: 'This day was grey from end to end.' }[[...shades][0]!]
    : `This day went ${strip.chords.map((chord) => chord.name).join(', ')}.`;
  const busiest = Math.max(...day.hours.map((hour) => windLevel(hour.wind)));
  const sun = day.sunrise.length + day.sunset.length > 0;
  return (
    <section className="part" aria-labelledby="how">
      <h2 id="how">How a day becomes a tune</h2>
      <p className="lead">
        Twenty-four hours are eight bars of a waltz: one hour is one beat, and one turn of the crank is three hours.
        Each kind of weather has its own teeth on the comb.
      </p>
      <Row title="Temperature is the melody" voices={['temperature']} strip={strip} day={day} pen
        text={`One tooth up is ${step} °${unit} warmer. The pen line is the thermometer. Every note lies within one tooth of it, and among those the one that fits the chord wins. What is usual for that week of the year sits near the middle, so a cold day sounds low and a warm one high.`} />
      <Row title="Wind and clouds are the left hand" voices={['wind']} strip={strip} day={day}
        text={`In still air it plays once every three hours. When leaves rustle it plays every hour, when branches move it takes two notes at a time, and when whole trees sway it never rests${busiest >= 3 ? ', as here' : ''}. Clouds choose the chords: major under a clear sky, their relative minor under a grey one. ${skies}`} />
      <Row title="Rain and snow fall on the highest teeth" voices={['rain', 'snow']} strip={strip} day={day} empty="No rain or snow that day, so the highest teeth rest."
        text={`A drizzle is one drop in an hour and a cloudburst is ${strip.box.bands.rain.length === 4 ? 'six' : 'four'}, never quite in time. Snow comes down in pairs, right on the beat.`} />
      <Row title="The sun runs up and down" voices={['sunrise', 'sunset']} strip={strip} day={day} empty="That day the sun did not cross the horizon, so nothing runs up or down."
        text={sun ? `A run of notes climbs when the sun comes over the horizon and comes back down when it leaves${day.sunrise[0] !== undefined && day.sunset[0] !== undefined ? `: here at ${clockAt(day, day.sunrise[0])} and at ${clockAt(day, day.sunset[0])}` : ''}.` : ''} />
    </section>
  );
}

interface RowProps { title: string; text: ReactNode; voices: Voice[]; strip: Strip; day: Day; pen?: boolean; empty?: string }

function Row({ title, text, voices, strip, day, pen, empty }: RowProps) {
  const frame = useRef<HTMLDivElement>(null);
  const needle = useRef<HTMLDivElement>(null);
  const width = useWidth(frame);
  const [on, setOn] = useState(false);
  const { box } = strip;
  const wanted = voices.join();
  const holes = useMemo(() => strip.holes.filter((hole) => {
    // The last chord belongs half to the melody and half to the left hand.
    const voice = hole.voice === 'midnight' ? (box.bands.temperature.includes(hole.line) ? 'temperature' : 'wind') : hole.voice;
    return wanted.split(',').includes(voice);
  }), [strip, box, wanted]);
  const live = useRef({ width, box });
  live.current = { width, box };

  const movement = useMemo(() => new Movement({
    move(position) {
      if (needle.current) needle.current.style.transform = `translateX(${(Math.min(position, DAY_SLOTS) / DAY_SLOTS) * live.current.width}px)`;
    },
    pluck: (line, wait) => speaker.strike(live.current.box, line, wait),
    auto: setOn,
  }, slotsPerSecond(EASY_TEMPO)), []);
  useEffect(() => { movement.load(holes, 0); }, [movement, holes]);
  useEffect(() => () => movement.destroy(), [movement]);

  const toggle = () => {
    if (movement.turning) { movement.halt(); return; }
    takeTurn(() => movement.halt());
    speaker.wake();
    movement.jump(0);
    movement.play();
  };

  // Only the teeth this voice can use, a little apart from each other.
  const used = pen ? box.bands.temperature : voices.includes('wind') ? box.bands.wind : voices.includes('rain') ? box.bands.rain : box.bands.temperature;
  const lines = [...used, ...holes.map((hole) => hole.line)];
  const first = Math.min(...lines);
  const last = Math.max(...lines);
  const gap = last - first < 8 ? 11 : 8;
  const y = (line: number) => 12 + (line - first) * gap;
  const height = y(last) + 12;
  const x = (slot: number) => (slot / DAY_SLOTS) * width;
  const silent = holes.length === 0;

  return (
    <div className="voice">
      <div>
        <h3>{title}</h3>
        <p>{silent && empty ? empty : text}</p>
        {!silent && <button type="button" className="button" onClick={toggle}>{on ? 'Stop' : 'Hear it alone'}<span className="hidden">: {title}</span></button>}
      </div>
      <div className="voice-strip" ref={frame}>
        {width > 0 && (
          <svg width={width} height={height} aria-hidden="true">
            <path className="paper-lines" d={Array.from({ length: last - first + 1 }, (_, i) => `M0 ${y(first + i)}H${width}`).join('')} />
            <path className="paper-bars" d={Array.from({ length: 9 }, (_, bar) => `M${Math.min(width - 0.5, Math.max(0.5, x(bar * 24)))} 4V${height - 4}`).join('')} />
            {pen && <path className="paper-trace" strokeWidth="1.5" d={trace(strip, day, (hours) => x(hours * 8), y)} />}
            {holes.map((hole) => <circle key={`${hole.slot}/${hole.line}`} cx={Math.min(width - 4, Math.max(4, x(hole.slot)))} cy={y(hole.line)} r={3.6} />)}
          </svg>
        )}
        <div className="needle" ref={needle} hidden={!on} />
        <p className="ticks" aria-hidden="true">{[0, 6, 12, 18, 24].map((hours) => <span key={hours}>{clockAt(day, hours)}</span>)}</p>
      </div>
    </div>
  );
}
