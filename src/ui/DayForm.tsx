import { useEffect, useId, useRef, useState, type FormEvent, type KeyboardEvent } from 'react';
import type { Request } from '../data/link.ts';
import { FIRST_DAY, findPlaces } from '../data/openmeteo.ts';
import { addDays, isRealDate, localTime, parseDate } from '../engine/time.ts';
import type { Place } from '../engine/weather.ts';
import { longDate, MONTHS } from '../text/words.ts';

interface Props {
  shown: Request;
  moon: boolean;
  busy: boolean;
  problem: string;
  /** `null` is the Moon. */
  onPunch(place: Place | null, date: string): void;
  onProblem(text: string): void;
}

const full = (place: Place) => [place.name, place.region].filter(Boolean).join(', ');
const isMoon = (text: string) => /^the moon$/i.test(text.trim());
const two = (value: number) => String(value).padStart(2, '0');

/** Yesterday, by the clock of the place. */
function lastDay(place: Place): string {
  const { year, month, day } = localTime(place.timeZone, Date.now());
  return addDays(`${year}-${two(month)}-${two(day)}`, -1);
}

export function DayForm({ shown, moon, busy, problem, onPunch, onProblem }: Props) {
  const id = useId();
  const [year, month, day] = parseDate(shown.date);
  const [text, setText] = useState(full(shown.place));
  const [place, setPlace] = useState<Place | null>(shown.place);
  const [when, setWhen] = useState({ day: String(day), month: String(month), year: String(year) });
  const [options, setOptions] = useState<Place[]>([]);
  const [open, setOpen] = useState(false);
  const [active, setActive] = useState(-1);
  const field = useRef<HTMLInputElement>(null);

  // Another day arrived, from a link or from the list below.
  useEffect(() => {
    const [y, m, d] = parseDate(moon ? '1969-07-20' : shown.date);
    setText(moon ? 'The Moon' : full(shown.place));
    setPlace(moon ? null : shown.place);
    setWhen({ day: String(d), month: String(m), year: String(y) });
    setOpen(false);
  }, [shown, moon]);

  useEffect(() => {
    if (place || isMoon(text) || text.trim().length < 2) { setOptions([]); return; }
    const control = new AbortController();
    const timer = setTimeout(() => {
      // The service knows towns, not "town, region": ask for the town.
      findPlaces(text.split(',')[0]!.trim(), control.signal)
        .then((found) => { setOptions(found); setActive(-1); setOpen(document.activeElement === field.current); })
        .catch((error: Error) => { if (!control.signal.aborted) onProblem(error.message); });
    }, 180);
    return () => { clearTimeout(timer); control.abort(); };
  }, [text, place, onProblem]);

  const choose = (option: Place) => { setPlace(option); setText(full(option)); setOpen(false); };

  const keys = (event: KeyboardEvent) => {
    if (event.key === 'Escape') { setOpen(false); return; }
    if (!options.length || (event.key !== 'ArrowDown' && event.key !== 'ArrowUp' && event.key !== 'Enter')) return;
    if (event.key === 'Enter') {
      if (open && options[active]) { event.preventDefault(); choose(options[active]); }
      return;
    }
    event.preventDefault();
    setOpen(true);
    const move = event.key === 'ArrowDown' ? 1 : -1;
    setActive((now) => (now + move + options.length) % options.length);
  };

  async function submit(event: FormEvent) {
    event.preventDefault();
    if (busy) return;
    if (isMoon(text)) { onPunch(null, ''); return; }
    const date = `${when.year.trim().padStart(4, '0')}-${two(Number(when.month))}-${two(Number(when.day))}`;
    if (!isRealDate(date)) { onProblem(`${when.day || 'That day'} ${MONTHS[Number(when.month) - 1]} ${when.year} is not on the calendar.`); return; }
    if (date < FIRST_DAY) { onProblem(`The weather archive starts on ${longDate(FIRST_DAY)}.`); return; }
    let where = place;
    if (!where) {
      const [town = '', ...rest] = text.split(',').map((part) => part.trim());
      if (town.length < 2) { onProblem('Write the name of a town first.'); return; }
      try {
        const found = await findPlaces(town);
        where = found.find((option) => rest.every((part) => option.region.toLowerCase().includes(part.toLowerCase()))) ?? found[0] ?? null;
      } catch (error) { onProblem((error as Error).message); return; }
      if (!where) { onProblem(`No town called ${town}. Check the spelling, or try the nearest large town.`); return; }
      choose(where);
    }
    const last = lastDay(where);
    if (date > last) { onProblem(`The archive ends yesterday, ${longDate(last)}.`); return; }
    onPunch(where, date);
  }

  return (
    <form className="ask" onSubmit={submit} noValidate>
      <div className="ask-place">
        <label htmlFor={`${id}-place`}>Place</label>
        <input
          id={`${id}-place`} ref={field} type="text" autoComplete="off" spellCheck={false} role="combobox" aria-expanded={open && options.length > 0}
          aria-controls={`${id}-list`} aria-autocomplete="list" aria-activedescendant={open && active >= 0 ? `${id}-${active}` : undefined}
          value={text} onChange={(event) => { setText(event.target.value); setPlace(null); }} onKeyDown={keys}
          onFocus={(event) => { event.target.select(); if (!place && options.length) setOpen(true); }} onBlur={() => setOpen(false)}
        />
        <ul id={`${id}-list`} role="listbox" aria-label="Places" hidden={!open || options.length === 0}>
          {options.map((option, i) => (
            <li
              key={`${option.latitude},${option.longitude}`} id={`${id}-${i}`} role="option" aria-selected={i === active}
              onPointerDown={(event) => event.preventDefault()} onClick={() => choose(option)}
            >
              <b>{option.name}</b>{option.region && `, ${option.region}`}
            </li>
          ))}
        </ul>
      </div>
      <fieldset className="ask-date">
        <legend>Day</legend>
        <input aria-label="Day of the month" inputMode="numeric" maxLength={2} size={2} value={when.day} onChange={(event) => setWhen({ ...when, day: event.target.value.replace(/\D/g, '') })} onFocus={(event) => event.target.select()} />
        <select aria-label="Month" value={when.month} onChange={(event) => setWhen({ ...when, month: event.target.value })}>
          {MONTHS.map((name, i) => <option key={name} value={i + 1}>{name}</option>)}
        </select>
        <input aria-label="Year" inputMode="numeric" maxLength={4} size={4} value={when.year} onChange={(event) => setWhen({ ...when, year: event.target.value.replace(/\D/g, '') })} onFocus={(event) => event.target.select()} />
      </fieldset>
      <button type="submit" className="button" aria-disabled={busy}>{busy ? 'Punching…' : 'Punch this day'}</button>
      <p className="ask-problem" role="alert">{problem}</p>
    </form>
  );
}
