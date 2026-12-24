import { DAY_SLOTS, SLOTS_PER_HOUR, type Strip } from '../engine/arrange.ts';
import type { Box } from '../engine/boxes.ts';
import { pluck, woodenBox } from './comb.ts';

/** Beats a minute at an easy turn of the crank. People turn a real one 120 to 180 times a minute. */
export const EASY_TEMPO = 66;
export const slotsPerSecond = (tempo: number) => (tempo / 60) * SLOTS_PER_HOUR;

/** A comb of 15, 20 or 30 teeth in a wooden box, on any audio context, live or offline. */
export class Comb {
  private readonly input: GainNode;
  private readonly sounds = new Map<number, AudioBuffer>();
  private readonly ringing = new Map<number, GainNode>();
  private readonly context: BaseAudioContext;
  private readonly box: Box;

  constructor(context: BaseAudioContext, box: Box) {
    this.context = context;
    this.box = box;
    this.input = context.createGain();
    const dry = context.createGain();
    const wet = context.createGain();
    dry.gain.value = 0.8;
    wet.gain.value = 0.5;
    const wood = context.createConvolver();
    wood.normalize = false;
    const [left, right] = woodenBox(context.sampleRate);
    const answer = context.createBuffer(2, left.length, context.sampleRate);
    answer.copyToChannel(left, 0);
    answer.copyToChannel(right, 1);
    wood.buffer = answer;
    // Many teeth at once must not clip.
    const limit = context.createDynamicsCompressor();
    limit.threshold.value = -9;
    limit.ratio.value = 6;
    limit.attack.value = 0.002;
    limit.release.value = 0.12;
    this.input.connect(dry).connect(limit);
    this.input.connect(wood).connect(wet).connect(limit);
    limit.connect(context.destination);
    for (const tooth of box.teeth) {
      const samples = pluck(tooth.midi, context.sampleRate);
      const buffer = context.createBuffer(1, samples.length, context.sampleRate);
      buffer.copyToChannel(samples, 0);
      this.sounds.set(tooth.line, buffer);
    }
  }

  strike(line: number, when: number, strength = 1) {
    const buffer = this.sounds.get(line);
    if (!buffer) return;
    // The next pin stops the tooth an instant before it lifts it again.
    const before = this.ringing.get(line);
    if (before) before.gain.setTargetAtTime(0, Math.max(0, when - 0.012), 0.003);
    const source = this.context.createBufferSource();
    source.buffer = buffer;
    const gain = this.context.createGain();
    gain.gain.value = strength;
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

/** Plays the whole strip into memory. */
export async function record(strip: Strip, tempo = EASY_TEMPO, rate = 44_100): Promise<AudioBuffer> {
  const pace = slotsPerSecond(tempo);
  const lead = 0.25;
  const context = new OfflineAudioContext(2, Math.ceil((lead + (DAY_SLOTS + 2) / pace + 3.5) * rate), rate);
  const comb = new Comb(context, strip.box);
  for (const hole of strip.holes) comb.strike(hole.line, lead + hole.slot / pace);
  return context.startRendering();
}
