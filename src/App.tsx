import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { speaker, warmUp } from './audio/player.ts';
import { EXAMPLES } from './data/days.ts';
import saved from './data/examples.json';
import { fromLink, MOON, toLink, type Request } from './data/link.ts';
import { fetchDay } from './data/openmeteo.ts';
import { arrange, type Strip } from './engine/arrange.ts';
import { BOXES, type BoxId } from './engine/boxes.ts';
import { MissingWeather, type Day, type Place } from './engine/weather.ts';
import { longDate, type Unit } from './text/words.ts';
import { DayForm } from './ui/DayForm.tsx';
import { Days } from './ui/Days.tsx';
import { Machine } from './ui/Machine.tsx';
import { Make } from './ui/Make.tsx';
import { Numbers } from './ui/Numbers.tsx';
import { Sources } from './ui/Sources.tsx';
import { Voices } from './ui/Voices.tsx';

type Saved = Record<string, Omit<Day, 'place' | 'date'>>;

/** The day from the saved ones, when it is one of them. */
function savedDay({ place, date }: Request): Day | null {
  const example = EXAMPLES.find((item) => item.date === date
    && Math.hypot(item.place.latitude - place.latitude, item.place.longitude - place.longitude) < 0.02);
  return example ? { place, date, ...(saved as Saved)[example.id]! } : null;
}


const DAYS = EXAMPLES.map(({ place, date }) => savedDay({ place, date, note: '' })!);
const FIRST: Request = { place: EXAMPLES[0]!.place, date: EXAMPLES[0]!.date, note: '' };
const usesFahrenheit = () => /-(US|LR|KY|BS|BZ|PW|FM|MH)$/i.test(navigator.language);

export function App() {
  const [shown, setShown] = useState<{ request: Request; day: Day | null }>(() => ({ request: FIRST, day: savedDay(FIRST) }));
  const [box, setBox] = useState<BoxId>('30');
  const [rest, setRest] = useState(8);
  const [unit, setUnit] = useState<Unit>(() => (usesFahrenheit() ? 'F' : 'C'));
  const [busy, setBusy] = useState(false);
  const [problem, setProblem] = useState('');
  const [said, setSaid] = useState('');
  const control = useRef<AbortController>(null);
  const eager = useRef(false);

  useEffect(warmUp, []);

  /** Shows whatever the address asks for. */
  const read = useCallback(async () => {
    control.current?.abort();
    setBusy(false);
    setProblem('');
    if (window.location.hash === MOON) {
      setShown((before) => ({ request: { ...before.request, note: '' }, day: null }));
      return;
    }
    const link = fromLink(window.location.hash);
    if (!link) { if (window.location.hash.length < 2) setShown({ request: FIRST, day: savedDay(FIRST) }); return; }
    setBox(link.box);
    const ready = savedDay(link.request);
    if (ready) { setShown({ request: link.request, day: ready }); return; }
    const mine = new AbortController();
    control.current = mine;
    setBusy(true);
    try {
      const day = await fetchDay(link.request.place, link.request.date, new Date().toISOString().slice(0, 10), mine.signal);
      if (mine.signal.aborted) return;
      setShown({ request: link.request, day });
      setSaid(`The strip for ${link.request.place.name}, ${longDate(link.request.date)}, is in the box.`);
    } catch (error) {
      if (mine.signal.aborted) return;
      setProblem(error instanceof MissingWeather ? 'The archive has no weather for that day yet. Try an earlier one.' : (error as Error).message);
    }
    setBusy(false);
  }, []);

  useEffect(() => {
    void read();
    const change = () => void read();
    window.addEventListener('hashchange', change);
    return () => window.removeEventListener('hashchange', change);
  }, [read]);

  const { request, day } = shown;
  const strip = useMemo((): Strip => (day
    ? arrange(day, BOXES[box], rest)
    : { box: BOXES[box], slot: rest / 4, holes: [], scale: { base: 0, step: 1 }, chords: [] }), [day, box, rest]);

  useEffect(() => {
    document.title = `${day ? `${day.place.name}, ${longDate(day.date)}` : 'The Moon'} | Wind-Up Weather`;
  }, [day]);

  /** The words and the box travel in the address too, without a step in the history for every letter. */
  const keep = (note: string, id: BoxId) => {
    if (!day) return;
    window.history.replaceState(null, '', toLink({ ...request, note: note.trim() }, id));
  };
  const write = (note: string) => { setShown({ request: { ...request, note }, day }); keep(note, box); };
  const fit = (id: BoxId) => { setBox(id); keep(request.note, id); };

  const punch = (place: Place | null, date: string) => {
    const hash = place ? toLink({ place, date, note: '' }, box) : MOON;
    if (hash === window.location.hash) void read();
    else window.location.hash = hash;
  };

  return (
    <>
      <header className="top">
        <h1>Wind-Up Weather</h1>
        <fieldset className="units">
          <legend className="hidden">Temperature</legend>
          {(['C', 'F'] as const).map((option) => (
            <label key={option}><input type="radio" name="unit" checked={unit === option} onChange={() => setUnit(option)} /><span>°{option}</span></label>
          ))}
        </fieldset>
        <p className="top-line">Any day since 1940, as a paper strip for a hand-cranked music box.</p>
        <DayForm shown={request} moon={!day} busy={busy} problem={problem} onPunch={punch} onProblem={setProblem} />
      </header>
      <main>
        <Machine strip={strip} day={day} unit={unit} note={request.note} link={day ? toLink(request, box) : MOON} eager={eager} onOwnDay={() => document.querySelector<HTMLInputElement>('.ask input')?.focus()} />
        {day && <Voices strip={strip} day={day} unit={unit} />}
        <Days days={DAYS} shown={day} onPick={() => { speaker.wake(); eager.current = true; }} />
        {day && <Make strip={strip} day={day} box={box} onBox={fit} rest={rest} onRest={setRest} note={request.note} onNote={write} />}
        {day && <section className="part part-flat"><Numbers day={day} strip={strip} unit={unit} /></section>}
      </main>
      <Sources />
      <p className="hidden" role="status">{said}</p>
    </>
  );
}
