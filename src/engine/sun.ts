/** Height of the sun, after the NOAA solar calculator (Meeus, low accuracy: well under a minute here). */

const RAD = Math.PI / 180;
const MINUTE = 60_000;

/** Height of the centre of the sun over the horizon, in degrees, without refraction. */
export function sunAltitude(instant: number, latitude: number, longitude: number): number {
  const t = (instant / 86_400_000 + 2_440_587.5 - 2_451_545) / 36_525;
  const meanLongitude = 280.46646 + t * (36_000.76983 + t * 0.0003032);
  const anomaly = (357.52911 + t * (35_999.05029 - 0.0001537 * t)) * RAD;
  const eccentricity = 0.016708634 - t * (0.000042037 + 0.0000001267 * t);
  const centre = Math.sin(anomaly) * (1.914602 - t * (0.004817 + 0.000014 * t))
    + Math.sin(2 * anomaly) * (0.019993 - 0.000101 * t) + Math.sin(3 * anomaly) * 0.000289;
  const node = (125.04 - 1934.136 * t) * RAD;
  const apparent = (meanLongitude + centre - 0.00569 - 0.00478 * Math.sin(node)) * RAD;
  const tilt = (23 + (26 + (21.448 - t * (46.815 + t * (0.00059 - t * 0.001813))) / 60) / 60
    + 0.00256 * Math.cos(node)) * RAD;
  const declination = Math.asin(Math.sin(tilt) * Math.sin(apparent));
  const y = Math.tan(tilt / 2) ** 2;
  const l0 = meanLongitude * RAD;
  const equation = 4 / RAD * (y * Math.sin(2 * l0) - 2 * eccentricity * Math.sin(anomaly)
    + 4 * eccentricity * y * Math.sin(anomaly) * Math.cos(2 * l0)
    - 0.5 * y * y * Math.sin(4 * l0) - 1.25 * eccentricity * eccentricity * Math.sin(2 * anomaly));
  const minutes = (instant / MINUTE) % 1440;
  const hourAngle = ((minutes + equation + 4 * longitude) / 4 - 180) * RAD;
  const sine = Math.sin(latitude * RAD) * Math.sin(declination)
    + Math.cos(latitude * RAD) * Math.cos(declination) * Math.cos(hourAngle);
  return Math.asin(Math.max(-1, Math.min(1, sine))) / RAD;
}

/** The sun is up when its upper edge shows: half a degree of refraction and a quarter of disc. */
export const HORIZON = -0.833;

/** Hours after `start` at which the sun rises and sets, within the next 24 hours. */
export function sunTimes(start: number, latitude: number, longitude: number): { rise: number[]; set: number[] } {
  const rise: number[] = [];
  const set: number[] = [];
  let before = sunAltitude(start, latitude, longitude) - HORIZON;
  for (let minute = 1; minute <= 1440; minute++) {
    const now = sunAltitude(start + minute * MINUTE, latitude, longitude) - HORIZON;
    if ((before < 0) !== (now < 0)) {
      const hour = (minute - 1 + before / (before - now)) / 60;
      (now >= 0 ? rise : set).push(hour);
    }
    before = now;
  }
  return { rise, set };
}
