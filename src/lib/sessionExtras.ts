/**
 * Two extras for Live Timing: the track and air temperature through a session, and every driver's best time in each
 * sector ranked across the field (with the ideal lap that the best sectors add up to). Pure functions, so they are
 * easy to test; the data comes from OpenF1 or Formula 1's live feed.
 */
import type { Lap, Weather } from '../api/openf1';

/* eslint-disable @typescript-eslint/no-explicit-any */
const list = (v: any): any[] => (Array.isArray(v) ? v : v && typeof v === 'object' ? Object.keys(v).sort((a, b) => Number(a) - Number(b)).map((k) => v[k]) : []);
const num = (v: unknown): number | null => {
  const n = typeof v === 'number' ? v : typeof v === 'string' && v.trim() ? Number(v) : NaN;
  return Number.isFinite(n) ? n : null;
};

export interface TempPoint {
  at: number;
  track: number;
  air: number;
}

/**
 * Drops single readings that jump far from both neighbours and straight back (a sensor glitch, such as one track
 * reading of 0 °C in the middle of a race). A real change lasts, so it is kept.
 */
export function despike(points: TempPoint[], limit = 6): TempPoint[] {
  return points.filter((p, i) => {
    const a = points[i - 1];
    const b = points[i + 1];
    if (!a || !b) return true;
    const odd = (k: 'track' | 'air') => Math.abs(p[k] - a[k]) > limit && Math.abs(p[k] - b[k]) > limit && Math.abs(a[k] - b[k]) <= limit;
    return !odd('track') && !odd('air');
  });
}

/** Temperature readings from OpenF1's weather list (one a minute), oldest first, without broken readings. */
export function tempsFromWeather(weather: Weather[]): TempPoint[] {
  return despike(
    weather
      .map((w) => ({ at: Date.parse(w.date), track: w.track_temperature, air: w.air_temperature }))
      .filter((p) => Number.isFinite(p.at) && p.track > -20 && p.track < 80 && p.air > -20 && p.air < 60)
      .sort((a, b) => a.at - b.at),
  );
}

export interface RaceAir { /** °C */ temp: number; /** mbar, at the track itself (not worked back to sea level) */ pressure: number; /** % */ humidity: number; /** km/h, null when not measured */ wind: number | null; /** 1 for standard air: sea level, 15 °C, dry. */ density: number }

/** The average air between a session's start and end, and how thick that makes it. Null without usable readings. */
export function averageAir(weather: Weather[], start: string, end: string): RaceAir | null {
  const from = Date.parse(start), to = Date.parse(end);
  const ok = (v: unknown, min: number, max: number) => typeof v === 'number' && v >= min && v <= max;
  const used = weather.filter((w) => Date.parse(w.date) >= from && Date.parse(w.date) <= to && ok(w.air_temperature, -20, 60) && ok(w.pressure, 600, 1100) && ok(w.humidity, 0, 100));
  if (!used.length) return null;
  const mean = (k: 'air_temperature' | 'pressure' | 'humidity' | 'wind_speed', from = used) => from.reduce((sum, w) => sum + w[k], 0) / from.length;
  const windy = used.filter((w) => ok(w.wind_speed, 0, 60)); // metres a second
  const [temp, pressure, humidity] = [mean('air_temperature'), mean('pressure'), mean('humidity')];
  // The gas law for dry air and water vapour, with Tetens' formula for how much vapour the air can hold.
  const vapour = (humidity / 100) * 6.1078 * 10 ** ((7.5 * temp) / (temp + 237.3));
  const kgPerM3 = (100 * ((pressure - vapour) / 287.05 + vapour / 461.5)) / (temp + 273.15);
  return { temp, pressure, humidity, wind: windy.length ? mean('wind_speed', windy) * 3.6 : null, density: kgPerM3 / 1.225 };
}

/** The same from Formula 1's live feed (WeatherDataSeries: every reading since the session's timing started). */
export function tempsFromFeed(series: any): TempPoint[] {
  return despike(list(series?.Series)
    .map((e) => ({ at: Date.parse(e?.Timestamp ?? ''), track: num(e?.Weather?.TrackTemp), air: num(e?.Weather?.AirTemp) }))
    .filter((p): p is TempPoint => Number.isFinite(p.at) && p.track != null && p.air != null && p.track > -20 && p.track < 80 && p.air > -20 && p.air < 60)
    .sort((a, b) => a.at - b.at));
}

/** How much a temperature moved over the session: last reading minus the first. */
export function tempChange(points: TempPoint[], key: 'track' | 'air'): number | null {
  if (points.length < 2) return null;
  return Math.round((points[points.length - 1][key] - points[0][key]) * 10) / 10;
}

/* ---------- Best sectors ---------- */

export interface SectorTime {
  driver: number;
  time: number;
}

export interface BestSectors {
  /** For each of the three sectors, every driver's best time, quickest first. */
  sectors: SectorTime[][];
  /** Each driver's ideal lap (their three best sectors added up), quickest first; only drivers with all three. */
  ideal: SectorTime[];
  /** The best sector times of the whole field added up, and who set each. */
  fieldIdeal: { time: number; by: number[] } | null;
}

/** A sector time is believable if it is between 5 seconds and 3 minutes (not a lap in the pit lane or a stoppage). */
const real = (t: number | null | undefined): t is number => t != null && t >= 5 && t <= 180;

/**
 * Best sector times from the laps (OpenF1 or recorded from the feed). Formula 1's feed also sends each driver's best
 * sectors directly (TimingStats); `feedStats` takes priority where given, as it includes laps from before this page
 * was open.
 */
export function bestSectors(laps: Lap[], feedStats?: any): BestSectors {
  const best = new Map<number, (number | null)[]>();
  const put = (driver: number, i: number, t: number) => {
    const b = best.get(driver) ?? [null, null, null];
    if (b[i] == null || t < (b[i] as number)) b[i] = t;
    best.set(driver, b);
  };
  for (const l of laps) {
    [l.duration_sector_1, l.duration_sector_2, l.duration_sector_3].forEach((t, i) => {
      if (real(t)) put(l.driver_number, i, t);
    });
  }
  const lines = feedStats?.Lines ?? {};
  for (const k of Object.keys(lines)) {
    const driver = Number(k);
    if (!driver) continue;
    list(lines[k]?.BestSectors).forEach((s, i) => {
      const t = num(s?.Value);
      if (i < 3 && real(t)) put(driver, i, t);
    });
  }
  const sectors = [0, 1, 2].map((i) =>
    [...best.entries()]
      .filter(([, b]) => b[i] != null)
      .map(([driver, b]) => ({ driver, time: b[i] as number }))
      .sort((a, b) => a.time - b.time || a.driver - b.driver),
  );
  const ideal = [...best.entries()]
    .filter(([, b]) => b.every((t) => t != null))
    .map(([driver, b]) => ({ driver, time: Math.round((b as number[]).reduce((s, t) => s + t, 0) * 1000) / 1000 }))
    .sort((a, b) => a.time - b.time || a.driver - b.driver);
  const fieldIdeal = sectors.every((s) => s.length)
    ? { time: Math.round(sectors.reduce((sum, s) => sum + s[0].time, 0) * 1000) / 1000, by: sectors.map((s) => s[0].driver) }
    : null;
  return { sectors, ideal, fieldIdeal };
}

/* ---------- Top speeds ---------- */

/** Formula 1's speed measuring points: the two intermediates, the finish line and the speed trap. */
export const SPEED_POINTS = [
  { key: 'I1', label: 'Intermediate 1', lap: 'i1_speed' },
  { key: 'I2', label: 'Intermediate 2', lap: 'i2_speed' },
  { key: 'FL', label: 'Finish line', lap: null },
  { key: 'ST', label: 'Speed trap', lap: 'st_speed' },
] as const;

/** A speed is believable between 50 and 400 km/h (0 or blank means the car was not measured). */
const realSpeed = (v: number | null | undefined): v is number => v != null && v >= 50 && v <= 400;

/**
 * Every driver's highest speed at each measuring point, fastest first (km/h; `time` holds the speed so the lists share
 * the best-sector shape). From the laps (OpenF1 has I1, I2 and the speed trap) and Formula 1's feed (TimingStats
 * BestSpeeds, which also has the finish line and covers laps from before this page was open).
 */
export function topSpeeds(laps: Lap[], feedStats?: any): SectorTime[][] {
  const best = SPEED_POINTS.map(() => new Map<number, number>());
  const put = (i: number, driver: number, v: number | null | undefined) => {
    if (realSpeed(v) && v > (best[i].get(driver) ?? 0)) best[i].set(driver, v);
  };
  for (const l of laps) SPEED_POINTS.forEach((p, i) => p.lap && put(i, l.driver_number, l[p.lap]));
  const lines = feedStats?.Lines ?? {};
  for (const k of Object.keys(lines)) {
    const driver = Number(k);
    if (driver) SPEED_POINTS.forEach((p, i) => put(i, driver, num(lines[k]?.BestSpeeds?.[p.key]?.Value)));
  }
  return best.map((m) => [...m.entries()].map(([driver, time]) => ({ driver, time })).sort((a, b) => b.time - a.time || a.driver - b.driver));
}

/** 83.456 as "1:23.456", 28.1 as "28.100". */
export function lapClock(t: number): string {
  const m = Math.floor(t / 60);
  const s = (t - m * 60).toFixed(3).padStart(6, '0');
  return m ? `${m}:${s}` : (t).toFixed(3);
}
