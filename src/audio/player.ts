import { DAY_SLOTS, dice, SLOTS_PER_HOUR, type Strip } from '../engine/arrange.ts';
import { BOXES, type Box } from '../engine/boxes.ts';
import { pluck, roundOff, woodenBox } from './comb.ts';

/** Beats a minute at an easy turn of the crank. People turn a real one 120 to 180 times a minute. */
export const EASY_TEMPO = 66;
export const slotsPerSecond = (tempo: number) => (tempo / 60) * SLOTS_PER_HOUR;

/** Every sound is worked out at this rate; the browser fits it to its own. */
const RATE = 44_100;
/** Set so that at an easy pace `roundOff` touches no more than an instant here and there. */
const LEVEL = 1.3;
const REACH = 8;
const teeth = new Map<number, AudioBuffer>();

function toothOf(midi: number): AudioBuffer {
  let buffer = teeth.get(midi);
  if (!buffer) {
    const samples = pluck(midi, RATE);
    buffer = new AudioBuffer({ length: samples.length, sampleRate: RATE, numberOfChannels: 1 });
    buffer.copyToChannel(samples, 0);
    teeth.set(midi, buffer);
  }
  return buffer;
}

/** Works out the 30 teeth while the page is idle, so that the first turn of the crank is not late. */
export function warmUp() {
  if (typeof AudioBuffer === 'undefined') return;
  const left = [...new Set(Object.values(BOXES).flatMap((box) => box.teeth.map((tooth) => tooth.midi)))];
  const later: (work: () => void) => void = window.requestIdleCallback ? (work) => window.requestIdleCallback(work) : (work) => setTimeout(work, 30);
  const next = () => {
    const midi = left.pop();
    if (midi === undefined) return;
    toothOf(midi);
    later(next);
  };
  later(next);
}

/** A comb of 15, 20 or 30 teeth in a wooden box, on any audio context, live or offline. */
export class Comb {
  private readonly input: GainNode;
  private readonly ringing = new Map<number, GainNode>();
  private readonly context: BaseAudioContext;
  private readonly box: Box;
  /** No two wheels sit at quite the same angle, so teeth plucked together sound a hair apart. In seconds. */
  private readonly late: number[];

  constructor(context: BaseAudioContext, box: Box, output: AudioNode = context.destination) {
    this.context = context;
    this.box = box;
    this.late = box.teeth.map((tooth) => 0.009 * dice(`wheel ${tooth.midi}`)());
    this.input = context.createGain();
    const wood = context.createConvolver();
    wood.normalize = false;
    const [left, right] = woodenBox(context.sampleRate);
    const answer = context.createBuffer(2, left.length, context.sampleRate);
    answer.copyToChannel(left, 0);
    answer.copyToChannel(right, 1);
    wood.buffer = answer;
    // A shaper reads its curve from -1 to 1, so the sound goes in divided by the reach of the curve.
    const level = context.createGain();
    level.gain.value = LEVEL / REACH;
    const top = context.createWaveShaper();
    top.curve = Float32Array.from({ length: 4097 }, (_, i) => roundOff((i / 2048 - 1) * REACH));
    this.input.connect(level);
    this.input.connect(wood).connect(level);
    level.connect(top).connect(output);
  }

  strike(line: number, passes: number) {
    const tooth = this.box.teeth[line];
    if (!tooth) return;
    const when = passes + this.late[line]!;
    // The next pin stops the tooth an instant before it lifts it again.
    const before = this.ringing.get(line);
    if (before) before.gain.setTargetAtTime(0, Math.max(0, when - 0.012), 0.003);
    const source = this.context.createBufferSource();
    source.buffer = toothOf(tooth.midi);
    const gain = this.context.createGain();
    const pan = this.context.createStereoPanner();
    pan.pan.value = 0.35 - (0.7 * line) / (this.box.teeth.length - 1);
    source.connect(gain).connect(pan).connect(this.input);
    source.start(when);
    source.onended = () => {
      gain.disconnect();
      pan.disconnect();
      if (this.ringing.get(line) === gain) this.ringing.delete(line);
    };
    this.ringing.set(line, gain);
  }
}

/** The one live output of the page. Browsers keep it asleep until somebody touches the page. */
class Speaker {
  private context: AudioContext | null = null;
  private combs = new Map<Box, Comb>();

  /** Call from a click, a key or a lifted finger. */
  wake() {
    if (typeof AudioContext === 'undefined') return;
    if (!this.context) {
      // On an iPhone, this keeps the sound on when the ringer is off, as in any music app.
      const session = (navigator as Navigator & { audioSession?: { type: string } }).audioSession;
      if (session) session.type = 'playback';
      this.context = new AudioContext({ latencyHint: 'interactive' });
    }
    if (this.context.state !== 'running') void this.context.resume().catch(() => {});
  }

  /** `wait` is in seconds from now. */
  strike(box: Box, line: number, wait: number) {
    if (!this.context || this.context.state !== 'running') return;
    let comb = this.combs.get(box);
    if (!comb) this.combs.set(box, comb = new Comb(this.context, box));
    comb.strike(line, this.context.currentTime + Math.max(0, wait));
  }
}

export const speaker = new Speaker();

/** Plays the whole strip into memory. */
export async function record(strip: Strip, tempo = EASY_TEMPO, rate = RATE): Promise<AudioBuffer> {
  const pace = slotsPerSecond(tempo);
  const lead = 0.25;
  const context = new OfflineAudioContext(2, Math.ceil((lead + (DAY_SLOTS + 2) / pace + 3.5) * rate), rate);
  const comb = new Comb(context, strip.box);
  for (const hole of strip.holes) comb.strike(hole.line, lead + hole.slot / pace);
  return context.startRendering();
}
