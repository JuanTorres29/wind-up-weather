import { useCallback, useEffect, useLayoutEffect, useMemo, useRef, useState, type CSSProperties, type KeyboardEvent, type PointerEvent, type RefObject } from 'react';
import { EASY_TEMPO, slotsPerSecond, speaker } from '../audio/player.ts';
import { SLOTS_PER_HOUR, type Strip } from '../engine/arrange.ts';
import type { Day } from '../engine/weather.ts';
import { hourOf, reading, summary, type Unit } from '../text/words.ts';
import { prefersStill, takeTurn, useTall, useWidth } from './hooks.ts';
import { END, Movement, TURN } from './movement.ts';
import { LEAD, Paper } from './Paper.tsx';
import { paintSky } from './sky.ts';
import { CrankDrawing, Works, WORKS } from './Works.tsx';

interface Props {
  strip: Strip;
  /** `null` is the Moon. */
  day: Day | null;
  unit: Unit;
  note: string;
  /** The address of this day, from the # on. */
  link: string;
  /** Play the next strip as soon as it is in. */
  eager: RefObject<boolean>;
  onOwnDay(): void;
}

export function Machine({ strip, day, unit, note, link, eager, onOwnDay }: Props) {
  const stage = useRef<HTMLDivElement>(null);
  const belt = useRef<HTMLDivElement>(null);
  const sky = useRef<HTMLCanvasElement>(null);
  const crank = useRef<HTMLDivElement>(null);
  const arm = useRef<SVGGElement>(null);
  const teeth = useRef<(SVGGElement | null)[]>([]);
  const [hour, setHour] = useState(0);
  const [auto, setAuto] = useState(false);
  const [touched, setTouched] = useState(false);
  const [copied, setCopied] = useState(false);

  const width = useWidth(stage);
  const tall = useTall(830);
  const mm = width === 0 ? 0 : width < 640 ? 3 : Math.max(3.6, Math.min(tall ? 5.2 : 4, width / 300));
  const slotPx = strip.slot * mm;
  const tip = Math.round(width * (width < 640 ? 0.3 : 0.32));
  const pad = width < 640 || !tall ? 26 : 34;
  const height = Math.round(70 * mm + 2 * pad);

  // The clockwork calls these many times a second, so they go around React.
  const live = useRef({ slotPx, box: strip.box, still: false });
  live.current = { slotPx, box: strip.box, still: live.current.still };

  const movement = useMemo(() => new Movement({
    move(position) {
      const { slotPx: size } = live.current;
      if (belt.current) belt.current.style.transform = `translate3d(${-position * size}px, 0, 0)`;
      if (sky.current) sky.current.style.transform = `translate3d(${-Math.max(0, position) * size}px, 0, 0)`;
      arm.current?.setAttribute('transform', `rotate(${(position / TURN) * 360 - 50})`);
      setHour(hourOf(position));
    },
    pluck(line, wait) {
      speaker.strike(live.current.box, line, wait);
      if (live.current.still) return;
      const swing = 0.5 * live.current.box.pitch;
      teeth.current[line]?.animate(
        [0, -1, 0.8, -0.6, 0.4, -0.2, 0].map((share) => ({ transform: `translateY(${share * swing}px)` })),
        { duration: 340, delay: Math.max(0, wait * 1000) },
      );
    },
    auto: setAuto,
  }, slotsPerSecond(EASY_TEMPO)), []);

  useEffect(() => () => movement.destroy(), [movement]);
  useEffect(() => {
    const hide = () => { if (document.hidden) movement.halt(); };
    document.addEventListener('visibilitychange', hide);
    return () => document.removeEventListener('visibilitychange', hide);
  }, [movement]);

  const stop = useCallback(() => movement.stop(), [movement]);

  // A new strip feeds in from the right, turning the crank as it comes.
  const fed = useRef<Strip | null>(null);
  useLayoutEffect(() => {
    if (!width) return;
    live.current.still = prefersStill();
    if (fed.current === strip) {
      movement.halt();
      movement.jump(Math.max(0, movement.position));
      return;
    }
    fed.current = strip;
    const play = eager.current;
    eager.current = false;
    if (play) { takeTurn(stop); setTouched(true); }
    movement.load(strip.holes, live.current.still ? 0 : (width - tip) / slotPx + 2, play);
  }, [movement, strip, width, tip, slotPx, eager, stop]);

  const skyWidth = Math.ceil(END * slotPx + width + 40);
  useEffect(() => {
    if (!sky.current || !width) return;
    const size = SLOTS_PER_HOUR * slotPx;
    paintSky(sky.current, day, { width: skyWidth, height, from: -tip / size, hour: size });
  }, [day, width, height, skyWidth, tip, slotPx]);

  const begin = () => { takeTurn(stop); setTouched(true); speaker.wake(); };
  const toggle = () => {
    if (movement.turning) { movement.stop(); return; }
    begin();
    movement.play();
  };

  const share = async () => {
    const url = new URL(link, window.location.href).href;
    try {
      if (navigator.share && window.matchMedia('(pointer: coarse)').matches) await navigator.share({ title: document.title, url });
      else await navigator.clipboard.writeText(url);
      setCopied(true);
      setTimeout(() => setCopied(false), 2500);
    } catch { /* Closing the share sheet is not a problem. */ }
  };

  // The crank follows the angle of the finger around its hub; the strip follows its distance.
  const grip = useRef<{ id: number; last: number; kind: 'crank' | 'strip' } | null>(null);
  const angle = (event: PointerEvent) => {
    const { left, top, width: wide, height: high } = crank.current!.getBoundingClientRect();
    return Math.atan2(event.clientY - top - high / 2, event.clientX - left - wide / 2);
  };
  const grab = (kind: 'crank' | 'strip') => (event: PointerEvent<HTMLElement>) => {
    if (event.button !== 0 || grip.current) return;
    begin();
    event.currentTarget.setPointerCapture(event.pointerId);
    grip.current = { id: event.pointerId, kind, last: kind === 'crank' ? angle(event) : event.clientX };
    movement.hold();
  };
  const drag = (event: PointerEvent) => {
    const held = grip.current;
    if (!held || held.id !== event.pointerId) return;
    if (held.kind === 'crank') {
      const now = angle(event);
      let turn = now - held.last;
      if (turn > Math.PI) turn -= 2 * Math.PI;
      if (turn < -Math.PI) turn += 2 * Math.PI;
      held.last = now;
      movement.pull((turn / (2 * Math.PI)) * TURN);
    } else {
      movement.pull((held.last - event.clientX) / slotPx);
      held.last = event.clientX;
    }
  };
  const drop = (event: PointerEvent) => {
    if (grip.current?.id !== event.pointerId) return;
    grip.current = null;
    // On a phone, sound may only start when the finger lifts.
    speaker.wake();
    movement.release();
  };

  const keys = (event: KeyboardEvent) => {
    const steps: Record<string, number> = {
      ArrowRight: 4, ArrowUp: 4, ArrowLeft: -4, ArrowDown: -4, PageUp: TURN, PageDown: -TURN,
    };
    const step = steps[event.key];
    if (step !== undefined) { begin(); movement.go(step); }
    else if (event.key === 'Home') movement.jump(0);
    else if (event.key === 'End') movement.jump(END);
    else if (event.key === ' ' || event.key === 'Enter') toggle();
    else return;
    event.preventDefault();
  };

  const now = day ? reading(day, hour, unit) : { when: 'The Sea of Tranquility.', temperature: 'No air, no weather, no tune.', sky: '' };
  const over = hour === 24;
  // The words written for somebody are the last thing out of the box.
  if (over && note) now.sky = note;
  const place = { '--tip': `${tip}px`, '--sky': `${height}px` } as CSSProperties;

  return (
    <section className="machine" aria-label="Music box" style={place}>
      <div className="stage" ref={stage} style={{ height }} onPointerDown={grab('strip')} onPointerMove={drag} onPointerUp={drop} onPointerCancel={drop}>
        <canvas className="sky" ref={sky} style={{ width: skyWidth, height: height + 1 }} />
        <div className="belt" ref={belt} style={{ left: tip - LEAD * mm, top: pad + ((70 - strip.box.width) / 2) * mm }}>
          {mm > 0 && <Paper strip={strip} day={day} mm={mm} unit={unit} note={note} />}
        </div>
        <div className="works-place" style={{ left: tip - (WORKS - 1.5) * mm, top: pad + ((70 - strip.box.width) / 2) * mm }}>
          {mm > 0 && <Works box={strip.box} mm={mm} teeth={teeth} />}
        </div>
        <div className="rod" />
      </div>
      <div className="bench">
        <div
          className="crank" ref={crank} role="slider" tabIndex={0} aria-label="Crank" aria-valuemin={0} aria-valuemax={24} aria-valuenow={hour}
          aria-valuetext={`${now.when} ${now.temperature} ${now.sky}`} onKeyDown={keys}
          onPointerDown={grab('crank')} onPointerMove={drag} onPointerUp={drop} onPointerCancel={drop}
        >
          <CrankDrawing arm={arm} />
        </div>
        <div className="told">
          <p className="reading">{now.when} {now.temperature} {now.sky}</p>
          <div className="told-row">
            <button type="button" className="button button-main" onClick={toggle}>{auto ? 'Stop' : 'Play it for me'}</button>
            <button type="button" className="button" onClick={share}>{copied ? 'Link copied' : 'Share this day'}</button>
          </div>
          <p className="hint">
            {over ? <button type="button" className="textual" onClick={onOwnDay}>Now try the day you were born</button>
              : !touched ? 'Or drag the red knob around, like on a real one.'
                : day ? summary(day, unit) : 'Three people were a long way from any weather that day.'}
          </p>
        </div>
      </div>
    </section>
  );
}
