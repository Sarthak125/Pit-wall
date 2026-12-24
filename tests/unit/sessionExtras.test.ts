import { describe, expect, it } from 'vitest';
import type { Lap, Weather } from '../../src/api/openf1';
import { averageAir, bestSectors, despike, lapClock, tempChange, tempsFromFeed, tempsFromWeather, topSpeeds } from '../../src/lib/sessionExtras';

const lap = (driver: number, n: number, s: [number | null, number | null, number | null]): Lap =>
  ({ date_start: null, driver_number: driver, lap_number: n, lap_duration: null, duration_sector_1: s[0], duration_sector_2: s[1], duration_sector_3: s[2], is_pit_out_lap: false });

describe('temperature through the session', () => {
  it('reads OpenF1 weather in time order and drops broken readings', () => {
    const w = (date: string, track: number, air: number) => ({ date, track_temperature: track, air_temperature: air }) as Weather;
    const p = tempsFromWeather([w('2026-11-29T16:02:00Z', 31, 24), w('2026-11-29T16:01:00Z', 32, 24.5), w('2026-11-29T16:03:00Z', 999, 24)]);
    expect(p.map((x) => x.track)).toEqual([32, 31]);
    expect(tempChange(p, 'track')).toBe(-1);
    expect(tempChange(p.slice(0, 1), 'air')).toBeNull();
  });
  it('drops a one-off sensor glitch but keeps a real change', () => {
    const pts = [30, 30.2, 0, 30.1, 30, 22, 21.8, 21.7].map((track, i) => ({ at: i * 60_000, track, air: 24 }));
    expect(despike(pts).map((p) => p.track)).toEqual([30, 30.2, 30.1, 30, 22, 21.8, 21.7]);
  });
  it('reads the live feed series, whether it arrives as a list or as numbered keys', () => {
    const series = { Series: { 0: { Timestamp: '2026-11-29T16:00:00Z', Weather: { AirTemp: '24.1', TrackTemp: '30.5' } }, 1: { Timestamp: '2026-11-29T16:01:00Z', Weather: { AirTemp: '24.0', TrackTemp: '30.1' } } } };
    expect(tempsFromFeed(series)).toEqual([
      { at: Date.parse('2026-11-29T16:00:00Z'), track: 30.5, air: 24.1 },
      { at: Date.parse('2026-11-29T16:01:00Z'), track: 30.1, air: 24 },
    ]);
    expect(tempsFromFeed(undefined)).toEqual([]);
  });
});

describe('the air during a race', () => {
  const [start, end] = ['2026-11-01T20:00:00+00:00', '2026-11-01T22:00:00+00:00'];
  const air = (temp: number, pressure: number, humidity: number, date = '2026-11-01T21:00:00+00:00') => ({ date, air_temperature: temp, pressure, humidity }) as Weather;
  it('is 1 for standard air, a quarter less in Mexico City, and less when humid', () => {
    expect(averageAir([air(15, 1013.25, 0)], start, end)!.density).toBeCloseTo(1, 3);
    expect(averageAir([air(24.2, 784, 40)], start, end)!.density).toBeCloseTo(0.745, 2); // OpenF1's average for the 2026 race
    expect(averageAir([air(30, 1010, 90)], start, end)!.density).toBeLessThan(averageAir([air(30, 1010, 10)], start, end)!.density);
  });
  it('averages only good readings from the race itself, and says so when there are none', () => {
    const before = air(40, 1000, 10, '2026-11-01T19:30:00+00:00');
    const broken = [air(20, 0, 50), { ...air(20, 1000, 50), humidity: null } as unknown as Weather];
    expect(averageAir([before, ...broken, air(20, 1000, 40), air(22, 1002, 60)], start, end)).toMatchObject({ temp: 21, pressure: 1001, humidity: 50 });
    expect(averageAir([before, ...broken], start, end)).toBeNull();
    // Wind comes in metres a second. A race without wind readings still has its air.
    expect(averageAir([{ ...air(20, 1000, 40), wind_speed: 2 }, { ...air(20, 1000, 40), wind_speed: 3 }, air(20, 1000, 40)], start, end)!.wind).toBeCloseTo(9);
    expect(averageAir([air(20, 1000, 40)], start, end)!.wind).toBeNull();
    expect(averageAir([], start, end)).toBeNull();
  });
});

describe('best sectors', () => {
  const laps = [
    lap(1, 1, [30.5, 40.2, 25.1]), lap(1, 2, [30.1, 40.9, 25.0]),
    lap(4, 1, [30.3, 39.8, 25.4]), lap(4, 2, [null, 39.9, 2]),
    lap(16, 1, [31, null, null]),
  ];
  it('ranks each driver\'s best time in each sector, quickest first', () => {
    const b = bestSectors(laps);
    expect(b.sectors[0]).toEqual([{ driver: 1, time: 30.1 }, { driver: 4, time: 30.3 }, { driver: 16, time: 31 }]);
    expect(b.sectors[1].map((s) => s.driver)).toEqual([4, 1]);
    // A 2-second "sector" is not a real time.
    expect(b.sectors[2]).toEqual([{ driver: 1, time: 25 }, { driver: 4, time: 25.4 }]);
  });
  it('adds up each driver\'s ideal lap and the field\'s', () => {
    const b = bestSectors(laps);
    expect(b.ideal).toEqual([{ driver: 1, time: 95.3 }, { driver: 4, time: 95.5 }]);
    expect(b.fieldIdeal).toEqual({ time: 94.9, by: [1, 4, 1] });
  });
  it('takes the live feed\'s best sectors too, which include laps from before the page was open', () => {
    const stats = { Lines: { 44: { BestSectors: [{ Value: '29.900' }, { Value: '' }, { Value: '24.800' }] } } };
    const b = bestSectors(laps, stats);
    expect(b.sectors[0][0]).toEqual({ driver: 44, time: 29.9 });
    expect(b.sectors[2][0]).toEqual({ driver: 44, time: 24.8 });
  });
  it('writes lap and sector times', () => {
    expect(lapClock(83.456)).toBe('1:23.456');
    expect(lapClock(28.1)).toBe('28.100');
    expect(lapClock(65.05)).toBe('1:05.050');
  });
});

describe('top speeds', () => {
  const sp = (driver: number, i1: number | null, i2: number | null, st: number | null): Lap =>
    ({ ...lap(driver, 1, [null, null, null]), i1_speed: i1, i2_speed: i2, st_speed: st });
  it('ranks each driver\'s highest speed at each point, fastest first, ignoring blanks and zeros', () => {
    const s = topSpeeds([sp(1, 290, 310, 320), sp(1, 295, 0, 318), sp(4, 292, 312, null), sp(16, null, null, 325)]);
    expect(s[0]).toEqual([{ driver: 1, time: 295 }, { driver: 4, time: 292 }]);
    expect(s[1].map((x) => x.driver)).toEqual([4, 1]);
    expect(s[2]).toEqual([]); // OpenF1 has no finish-line speed
    expect(s[3]).toEqual([{ driver: 16, time: 325 }, { driver: 1, time: 320 }]);
  });
  it('takes the live feed\'s best speeds, including the finish line', () => {
    const stats = { Lines: { 44: { BestSpeeds: { I1: { Value: '301' }, FL: { Value: '277' }, ST: { Value: '' } } } } };
    const s = topSpeeds([sp(1, 295, null, 320)], stats);
    expect(s[0].map((x) => x.driver)).toEqual([44, 1]);
    expect(s[2]).toEqual([{ driver: 44, time: 277 }]);
    expect(s[3]).toEqual([{ driver: 1, time: 320 }]);
  });
});
