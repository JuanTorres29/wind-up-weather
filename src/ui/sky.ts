/** Paints 24 hours of sky side by side: the height of the sun gives the light, the record gives the clouds. */

import { dice } from '../engine/arrange.ts';
import { sunAltitude } from '../engine/sun.ts';
import type { Day } from '../engine/weather.ts';

type Colour = readonly [number, number, number];
const hex = (value: string): Colour => [1, 3, 5].map((at) => parseInt(value.slice(at, at + 2), 16)) as unknown as Colour;

/** Height of the sun in degrees, colour overhead, colour near the horizon. */
const LIGHT = ([
  [-90, '#070b28', '#141c48'],
  [-18, '#080d2c', '#18204e'],
  [-12, '#10193f', '#2d3a74'],
  [-7, '#23336f', '#75608f'],
  [-3, '#4766a6', '#e39478'],
  [1, '#6b93cb', '#fbc08f'],
  [6, '#6aa4dd', '#f3dfc0'],
  [15, '#569adf', '#cfe5f3'],
  [40, '#3c88d8', '#b2d9f4'],
  [90, '#2f7dd1', '#a6d3f3'],
] as const).map(([height, zenith, horizon]) => ({ height, zenith: hex(zenith), horizon: hex(horizon) }));

const GREY_DAY = { zenith: hex('#8c9aab'), horizon: hex('#c9d2da') };
const GREY_NIGHT = { zenith: hex('#12182f'), horizon: hex('#232b49') };
const CLOUD_DAY = { lit: hex('#ffffff'), shade: hex('#aebccb') };
const CLOUD_DUSK = { lit: hex('#ffd3b4'), shade: hex('#8d7f9f') };
const CLOUD_NIGHT = { lit: hex('#39436c'), shade: hex('#1b2344') };

const mix = (a: number, b: number, share: number) => a + (b - a) * share;
const blend = (a: Colour, b: Colour, share: number): Colour => [mix(a[0], b[0], share), mix(a[1], b[1], share), mix(a[2], b[2], share)];
const smooth = (low: number, high: number, value: number) => {
  const t = Math.max(0, Math.min(1, (value - low) / (high - low)));
  return t * t * (3 - 2 * t);
};

function light(height: number) {
  const next = Math.max(1, LIGHT.findIndex((stop) => stop.height >= height));
  const [a, b] = [LIGHT[next - 1]!, LIGHT[next]!];
  const share = (height - a.height) / (b.height - a.height);
  return { zenith: blend(a.zenith, b.zenith, share), horizon: blend(a.horizon, b.horizon, share) };
}

/** Smooth noise between 0 and 1 that never repeats across a day. */
function noise(seed: string) {
  const random = dice(seed);
  const size = 256;
  const lattice = Float32Array.from({ length: size * size }, random);
  const at = (x: number, y: number) => lattice[(y & 255) * size + (x & 255)]!;
  const single = (x: number, y: number) => {
    const left = Math.floor(x);
    const top = Math.floor(y);
    const u = x - left;
    const v = y - top;
    const su = u * u * (3 - 2 * u);
    const sv = v * v * (3 - 2 * v);
    return mix(mix(at(left, top), at(left + 1, top), su), mix(at(left, top + 1), at(left + 1, top + 1), su), sv);
  };
  return (x: number, y: number) => single(x, y) * 0.52 + single(x * 2.1 + 17, y * 2.1 + 9) * 0.29
    + single(x * 4.3 + 41, y * 4.3 + 23) * 0.13 + single(x * 8.9 + 5, y * 8.9 + 61) * 0.06;
}

export interface View {
  width: number;
  height: number;
  /** Hour of the day at the left edge. */
  from: number;
  /** CSS pixels in an hour. */
  hour: number;
}

/** `null` is a place without air. */
export function paintSky(canvas: HTMLCanvasElement, day: Day | null, view: View) {
  const ratio = Math.min(2, window.devicePixelRatio || 1, 8192 / view.width);
  const width = Math.max(1, Math.round(view.width * ratio));
  const height = Math.max(1, Math.round(view.height * ratio));
  canvas.width = width;
  canvas.height = height;
  const context = canvas.getContext('2d');
  if (!context) return;
  if (!day) {
    context.fillStyle = '#05060f';
    context.fillRect(0, 0, width, height);
    return;
  }

  const { latitude, longitude } = day.place;
  const sun = (hour: number) => sunAltitude(day.start + hour * 3_600_000, latitude, longitude);
  /** Between the middles of two hours, a value slides from one to the other. */
  const slide = (pick: 'cloud' | 'wind' | 'rain') => (hour: number) => {
    const at = Math.max(0, Math.min(23, hour - 0.5));
    const low = Math.floor(at);
    return mix(day.hours[low]![pick], day.hours[Math.min(23, low + 1)]![pick], at - low);
  };
  const cloud = slide('cloud');
  const wind = slide('wind');
  const rainfall = slide('rain');
  const seed = `${day.date} ${latitude.toFixed(1)}`;
  const field = noise(`sky ${seed}`);

  // The light and the clouds are soft, so half the size is plenty.
  const wide = Math.ceil(view.width / 2);
  const high = Math.ceil(view.height / 2);
  const small = document.createElement('canvas');
  small.width = wide;
  small.height = high;
  const brush = small.getContext('2d')!;
  const image = brush.createImageData(wide, high);
  const pixels = image.data;
  const cover = new Float32Array(wide * high);
  const scale = Math.max(0.5, Math.min(1, view.height / 420));
  for (let x = 0; x < wide; x++) {
    const hour = view.from + (x * 2) / view.hour;
    const altitude = sun(hour);
    const clouds = cloud(hour) / 100;
    const heavy = Math.min(1, Math.sqrt(rainfall(hour) / 14));
    const daylight = smooth(-9, 8, altitude);
    const dusk = smooth(-12, 0, altitude) * (1 - smooth(1, 16, altitude));
    const clear = light(altitude);
    const grey = smooth(0.55, 1, clouds) * 0.92;
    const zenith = blend(clear.zenith, blend(GREY_NIGHT.zenith, GREY_DAY.zenith, daylight), grey);
    const horizon = blend(clear.horizon, blend(GREY_NIGHT.horizon, GREY_DAY.horizon, daylight), grey * 0.9);
    let lit = blend(CLOUD_NIGHT.lit, CLOUD_DAY.lit, daylight);
    let shade = blend(CLOUD_NIGHT.shade, CLOUD_DAY.shade, daylight);
    // A closed sky is one soft grey: it hides both the sunset and the edges of the clouds.
    const glow = dusk * (1 - 0.72 * grey);
    const flat = blend(blend(GREY_NIGHT.horizon, GREY_DAY.horizon, daylight), zenith, 0.35);
    lit = blend(blend(blend(lit, CLOUD_DUSK.lit, glow * 0.75), shade, heavy * 0.7), flat, grey * 0.62);
    shade = blend(blend(blend(shade, CLOUD_DUSK.shade, glow * 0.6), [38, 46, 74], heavy * 0.55 * (0.4 + 0.6 * daylight)), flat, grey * 0.5 * (1 - heavy * 0.6));
    // The noise gathers around one half: this threshold leaves about the right share of sky covered.
    const edge = 0.76 - 0.52 * clouds;
    const opacity = clouds < 0.03 ? 0 : 1;
    for (let y = 0; y < high; y++) {
      const down = y / high;
      const drop = smooth(0, 1, down);
      const u = (x * 2) / (168 * scale);
      const v = (y * 2) / (86 * scale) + down * 1.2;
      const value = field(u, v);
      const body = opacity * smooth(edge - 0.02, edge + 0.13, value);
      // A cloud is bright where there is less of it above.
      const above = field(u - 0.05, v - 0.35);
      const bright = smooth(-0.13, 0.13, value - above + 0.03);
      const at = (y * wide + x) * 4;
      const cut = body * (0.94 - 0.25 * down);
      cover[y * wide + x] = body;
      for (let channel = 0; channel < 3; channel++) {
        const sky = mix(zenith[channel]!, horizon[channel]!, drop);
        pixels[at + channel] = mix(sky, mix(shade[channel]!, lit[channel]!, bright), cut);
      }
      pixels[at + 3] = 255;
    }
  }
  brush.putImageData(image, 0, 0);
  context.imageSmoothingQuality = 'high';
  context.drawImage(small, 0, 0, width, height);
  context.scale(ratio, ratio);

  const random = dice(`marks ${seed}`);
  // Stars, where the sky is dark and open.
  for (let i = 0; i < (view.width * view.height) / 950; i++) {
    const x = random() * view.width;
    const y = random() * view.height;
    const size = random() ** 5;
    const dark = 1 - smooth(-13, -7, sun(view.from + x / view.hour));
    const open = 1 - Math.min(1, cover[Math.min(high - 1, y >> 1) * wide + Math.min(wide - 1, x >> 1)]! * 1.6);
    const glow = dark * open * (0.35 + 0.65 * random());
    if (glow < 0.08) continue;
    context.fillStyle = `rgba(233, 240, 255, ${glow.toFixed(2)})`;
    context.beginPath();
    context.arc(x, y, (0.45 + size * 0.95) * Math.max(0.7, scale), 0, 7);
    context.fill();
  }

  const first = Math.max(0, Math.floor(view.from));
  const last = Math.min(24, Math.ceil(view.from + view.width / view.hour));
  context.lineCap = 'round';
  for (let h = first; h < last; h++) {
    const { rain, snow } = day.hours[h]!;
    const left = (h - view.from) * view.hour;
    const day_ = smooth(-9, 6, sun(h + 0.5));
    const area = (view.hour * view.height) / 1000;
    const slant = Math.min(1.1, wind(h + 0.5) / 65);
    if (rain >= 0.1) {
      // More rain, more and longer streaks.
      const strength = Math.min(1, Math.sqrt(rain / 14));
      const count = Math.round(area * (0.7 + 6.5 * strength));
      context.lineWidth = Math.max(0.7, (0.8 + 0.5 * strength) * scale);
      context.strokeStyle = `rgba(226, 238, 252, ${(0.26 + 0.3 * day_ + 0.12 * strength).toFixed(2)})`;
      context.beginPath();
      for (let i = 0; i < count; i++) {
        const x = left + random() * view.hour;
        const y = view.height * (0.06 + 0.94 * random());
        const length = (7 + 15 * strength) * (0.6 + 0.8 * random()) * scale;
        context.moveTo(x, y);
        context.lineTo(x - length * slant, y + length);
      }
      context.stroke();
    }
    if (snow >= 0.01) {
      const count = Math.round(area * (1 + 7 * Math.min(1, Math.sqrt(snow / 2))));
      context.fillStyle = `rgba(255, 255, 255, ${(0.55 + 0.4 * day_).toFixed(2)})`;
      for (let i = 0; i < count; i++) {
        context.beginPath();
        context.arc(left + random() * view.hour, random() * view.height, (0.8 + 1.5 * random()) * scale, 0, 7);
        context.fill();
      }
    }
  }
}
