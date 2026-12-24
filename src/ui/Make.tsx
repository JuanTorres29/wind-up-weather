import { useDeferredValue, useMemo, useState } from 'react';
import { EASY_TEMPO, record } from '../audio/player.ts';
import { midi, wav } from '../audio/files.ts';
import { NOTE_LENGTH } from '../data/link.ts';
import type { Strip } from '../engine/arrange.ts';
import type { BoxId } from '../engine/boxes.ts';
import type { Day } from '../engine/weather.ts';
import { colour, cutFile, layout, type PaperName, type Sheet } from '../print/sheet.ts';
import { longDate } from '../text/words.ts';
import boldFont from '../assets/national-park-bold.ttf?url';
import regularFont from '../assets/national-park-regular.ttf?url';

interface Props {
  strip: Strip;
  day: Day;
  box: BoxId;
  onBox(box: BoxId): void;
  rest: number;
  onRest(rest: number): void;
  note: string;
  onNote(note: string): void;
}

const usesLetter = () => /-(US|CA|MX|CO|CL|VE|PH|GT|CR|PA|DO|SV|HN|NI)$/i.test(navigator.language);

function save(content: Blob, name: string) {
  const link = document.createElement('a');
  link.href = URL.createObjectURL(content);
  link.download = name;
  link.click();
  setTimeout(() => URL.revokeObjectURL(link.href), 60_000);
}

export function Make({ strip, day, box, onBox, rest, onRest, note, onNote }: Props) {
  const [paper, setPaper] = useState<PaperName>(() => (usesLetter() ? 'Letter' : 'A4'));
  const [working, setWorking] = useState('');
  const [problem, setProblem] = useState('');
  const calm = useDeferredValue(note);
  const made = useMemo(() => layout(strip, day, calm, paper), [strip, day, calm, paper]);
  const title = `${day.place.name}, ${longDate(day.date)}`;
  const name = `${day.place.name.normalize('NFD').replace(/[^a-z0-9]+/gi, ' ').trim().replaceAll(' ', '-').toLowerCase() || 'day'}-${day.date}`;

  const run = (what: string, work: () => Promise<void> | void) => async () => {
    if (working) return;
    setWorking(what);
    setProblem('');
    try { await work(); } catch { setProblem(`The ${what} could not be made in this browser.`); }
    setWorking('');
  };
  const savePdf = run('PDF', async () => {
    const bytes = (url: string) => fetch(url).then((response) => response.arrayBuffer());
    const [{ pdf, paintWords }, regular, bold] = await Promise.all([import('../print/pdf.ts'), bytes(regularFont), bytes(boldFont)]);
    const file = await pdf(layout(strip, day, note, paper).sheets, title, { regular, bold }, paintWords);
    save(new Blob([file as Uint8Array<ArrayBuffer>], { type: 'application/pdf' }), `${name}.pdf`);
  });
  const saveCut = run('SVG', () => save(new Blob([cutFile(strip, title)], { type: 'image/svg+xml' }), `${name}-cut.svg`));
  const saveMidi = run('MIDI file', () => save(midi(strip, title, EASY_TEMPO), `${name}.mid`));
  const saveSound = run('sound', async () => {
    const sound = await record(strip);
    save(wav([sound.getChannelData(0), sound.getChannelData(1)], sound.sampleRate), `${name}.wav`);
  });

  return (
    <section className="part make" aria-labelledby="make">
      <div className="make-text">
        <h2 id="make">Play it on a real one</h2>
        <p className="lead">
          Music boxes that read paper strips are sold as kits with 15, 20 or 30 teeth, a crank and a punch.
          The strip below is drawn at true size for yours.
        </p>
        <fieldset className="choice">
          <legend>Teeth on your box</legend>
          {(['15', '20', '30'] as const).map((id) => (
            <label key={id}><input type="radio" name="box" checked={box === id} onChange={() => onBox(id)} /><span>{id}</span></label>
          ))}
        </fieldset>
        <fieldset className="choice">
          <legend>Paper</legend>
          {(['A4', 'Letter'] as const).map((id) => (
            <label key={id}><input type="radio" name="paper" checked={paper === id} onChange={() => setPaper(id)} /><span>{id}</span></label>
          ))}
        </fieldset>
        <label className="line">
          <span>A few words for the end of the strip</span>
          <input type="text" maxLength={NOTE_LENGTH} value={note} placeholder="For Ana, the day you were born" onChange={(event) => onNote(event.target.value)} />
        </label>
        <label className="line line-range">
          <span>Shortest distance between two notes on one tooth: <b>{rest} mm</b></span>
          <input type="range" min={6} max={12} step={1} value={rest} onChange={(event) => onRest(Number(event.target.value))} />
        </label>
        <div className="saves">
          <button type="button" className="button button-main" onClick={savePdf}>{working === 'PDF' ? 'Drawing…' : 'Download the strip (PDF)'}</button>
          <button type="button" className="button" onClick={saveCut}>SVG for a cutting machine</button>
          <button type="button" className="button" onClick={saveSound}>{working === 'sound' ? 'Playing it…' : 'Sound (WAV)'}</button>
          <button type="button" className="button" onClick={saveMidi}>MIDI</button>
        </div>
        <p className="ask-problem" role="alert">{problem}</p>
      </div>
      <div className="make-sheet">
        <SheetView sheet={made.sheets[0]!} label={`Printed sheet with the strip for ${title}`} />
        <ol className="steps">
          <li>Print at 100 % on thin card. The ruler on the sheet must measure 50 mm.</li>
          <li>Punch the short test strip first. You should hear a scale going up; if it goes down, turn the strip over.</li>
          <li>Glue the pieces of the day end to end, then punch every circle.</li>
          <li>Feed in the slanted end and turn.</li>
        </ol>
      </div>
    </section>
  );
}

function SheetView({ sheet: { width, height, marks }, label }: { sheet: Sheet; label: string }) {
  return (
    <svg className="sheet" viewBox={`0 0 ${width} ${height}`} role="img" aria-label={label}>
      {marks.map((mark, i) => (mark.kind === 'path'
        ? <path key={i} d={mark.d} fill={mark.fill ? colour(mark.fill) : 'none'} stroke={mark.stroke ? colour(mark.stroke) : 'none'} strokeWidth={(mark.width ?? 0.2) * 1.6} />
        : <text key={i} x={mark.x} y={mark.y} fontSize={mark.size} fontWeight={mark.bold ? 700 : 400} textAnchor={mark.anchor ?? 'start'} fill={colour(mark.tone)}>{mark.text}</text>))}
    </svg>
  );
}
