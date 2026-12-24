import { SLOTS_PER_HOUR, type Strip } from '../engine/arrange.ts';

/** A 16-bit WAV file. */
export function wav(channels: Float32Array[], rate: number): Blob {
  const frames = channels[0]!.length;
  const size = frames * channels.length * 2;
  const view = new DataView(new ArrayBuffer(44 + size));
  const text = (at: number, value: string) => [...value].forEach((letter, i) => view.setUint8(at + i, letter.charCodeAt(0)));
  text(0, 'RIFF');
  view.setUint32(4, 36 + size, true);
  text(8, 'WAVEfmt ');
  view.setUint32(16, 16, true);
  view.setUint16(20, 1, true);
  view.setUint16(22, channels.length, true);
  view.setUint32(24, rate, true);
  view.setUint32(28, rate * channels.length * 2, true);
  view.setUint16(32, channels.length * 2, true);
  view.setUint16(34, 16, true);
  text(36, 'data');
  view.setUint32(40, size, true);
  let at = 44;
  for (let i = 0; i < frames; i++) {
    for (const channel of channels) {
      const value = Math.max(-1, Math.min(1, channel[i]!));
      view.setInt16(at, Math.round(value * 32_767), true);
      at += 2;
    }
  }
  return new Blob([view.buffer], { type: 'audio/wav' });
}

/** A standard MIDI file, for other strip cutters and for music software. */
export function midi(strip: Strip, title: string, tempo: number): Blob {
  const PER_SLOT = 60;
  const bytes = (value: number, count: number) => Array.from({ length: count }, (_, i) => (value >> (8 * (count - 1 - i))) & 255);
  const length = (value: number) => {
    const parts = [value & 127];
    while ((value >>= 7) > 0) parts.unshift((value & 127) | 128);
    return parts;
  };
  const name = [...new TextEncoder().encode(title)].slice(0, 120);
  const events = strip.holes.flatMap(({ slot, line }) => {
    const at = Math.round(slot * PER_SLOT);
    const note = strip.box.teeth[line]!.midi;
    return [{ at, data: [0x90, note, 88] }, { at: at + PER_SLOT * 3, data: [0x80, note, 0] }];
  }).sort((a, b) => a.at - b.at || a.data[0]! - b.data[0]!);
  let clock = 0;
  const track = [
    0, 0xff, 0x03, ...length(name.length), ...name,
    0, 0xff, 0x51, 3, ...bytes(Math.round(60_000_000 / tempo), 3),
    0, 0xff, 0x58, 4, 3, 2, 24, 8,
    0, 0xc0, 10,
    ...events.flatMap(({ at, data }) => {
      const wait = length(at - clock);
      clock = at;
      return [...wait, ...data];
    }),
    0, 0xff, 0x2f, 0,
  ];
  const file = [
    0x4d, 0x54, 0x68, 0x64, ...bytes(6, 4), ...bytes(0, 2), ...bytes(1, 2), ...bytes(PER_SLOT * SLOTS_PER_HOUR, 2),
    0x4d, 0x54, 0x72, 0x6b, ...bytes(track.length, 4), ...track,
  ];
  return new Blob([new Uint8Array(file)], { type: 'audio/midi' });
}
