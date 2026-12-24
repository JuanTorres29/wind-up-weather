import { memo, type RefObject } from 'react';
import { lineY, type Box } from '../engine/boxes.ts';

/** The steel comb, with its tips on the line where the holes play. `tip` is that line, in millimetres from the left. */
export const WORKS = 24;

export const Works = memo(function Works({ box, mm, teeth }: { box: Box; mm: number; teeth: RefObject<(SVGGElement | null)[]> }) {
  const tip = WORKS - 1.5;
  const last = box.teeth.length - 1;
  const reach = (line: number) => 8 + (8 * line) / last;
  const top = box.margin - box.pitch * 0.9;
  const bottom = box.width - box.margin + box.pitch * 0.9;
  const thick = box.pitch * 0.6;
  return (
    <svg className="works" width={WORKS * mm} height={box.width * mm} viewBox={`0 0 ${WORKS} ${box.width}`} aria-hidden="true">
      <defs>
        <linearGradient id="steel" x1="0" x2="1" y1="0" y2="0">
          <stop offset="0" stopColor="#8f9bb0" /><stop offset="0.35" stopColor="#d5dce7" /><stop offset="1" stopColor="#aab4c6" />
        </linearGradient>
        <linearGradient id="tooth" x1="0" x2="0" y1="0" y2="1">
          <stop offset="0" stopColor="#f7f9fc" /><stop offset="0.45" stopColor="#c3ccda" /><stop offset="1" stopColor="#7f8ba3" />
        </linearGradient>
        <linearGradient id="rod" x1="0" x2="1" y1="0" y2="0">
          <stop offset="0" stopColor="#77839b" /><stop offset="0.35" stopColor="#f3f6fa" /><stop offset="1" stopColor="#6d7992" />
        </linearGradient>
      </defs>
      {box.teeth.map(({ line, name }) => (
        <g key={name} ref={(element) => { teeth.current[line] = element; }}>
          <rect x={tip - reach(line) - 1} y={lineY(box, line) - thick / 2} width={reach(line) + 1} height={thick} rx={thick * 0.3} fill="url(#tooth)" />
        </g>
      ))}
      <path fill="url(#steel)" d={`M1.6 ${top}H${tip - 8}L${tip - 16} ${bottom}H1.6A1.2 1.2 0 0 1 .4 ${bottom - 1.2}V${top + 1.2}A1.2 1.2 0 0 1 1.6 ${top}Z`} />
      {[0.22, 0.78].map((share) => {
        const y = top + (bottom - top) * share;
        return (
          <g key={share}>
            <circle cx={3.4} cy={y} r={1.75} fill="#eef2f7" stroke="#7f8ba3" strokeWidth={0.25} />
            <path d={`M2.2 ${y - 0.8}L4.6 ${y + 0.8}`} stroke="#66728b" strokeWidth={0.5} strokeLinecap="round" />
          </g>
        );
      })}
      <rect x={tip - 0.1} y={0} width={1.5} height={box.width} fill="url(#rod)" />
      <path stroke="#3d4866" strokeWidth={0.32} strokeLinecap="round" d={box.teeth.map(({ line }) => `M${tip + 0.25} ${lineY(box, line)}h.8`).join('')} />
    </svg>
  );
});

/** Seen face on: hub, arm and a red wooden knob. */
export function CrankDrawing({ arm }: { arm: RefObject<SVGGElement | null> }) {
  return (
    <svg viewBox="-100 -100 200 200" aria-hidden="true">
      <defs>
        <radialGradient id="wood" cx="0.36" cy="0.3" r="0.8">
          <stop offset="0" stopColor="#f26a7c" /><stop offset="0.4" stopColor="#cf2744" /><stop offset="1" stopColor="#8e1230" />
        </radialGradient>
        <linearGradient id="arm" x1="0" x2="1" y1="0" y2="0">
          <stop offset="0" stopColor="#8b97ad" /><stop offset="0.4" stopColor="#eef2f8" /><stop offset="1" stopColor="#77839b" />
        </linearGradient>
      </defs>
      <rect x="-4" y="-100" width="8" height="100" fill="url(#rod)" />
      <circle className="crank-path" r="66" />
      <g ref={arm}>
        <rect x="-7.5" y="-72" width="15" height="84" rx="7.5" fill="url(#arm)" stroke="#5f6b85" strokeWidth="0.8" />
        <ellipse cx="2.5" cy="-62" rx="22" ry="22" fill="#17204a" opacity="0.18" />
        <circle cy="-66" r="21" fill="url(#wood)" />
        <circle cy="-66" r="4.2" fill="#e3e8f0" stroke="#7b1029" strokeWidth="0.8" />
      </g>
      <circle r="12" fill="#e9edf4" stroke="#5f6b85" strokeWidth="0.9" />
      <path d="M-6 -6L6 6" stroke="#5f6b85" strokeWidth="2.6" strokeLinecap="round" />
    </svg>
  );
}
