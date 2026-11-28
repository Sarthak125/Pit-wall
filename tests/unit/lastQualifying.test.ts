import { afterEach, describe, expect, it, vi } from 'vitest';
import { readFileSync } from 'node:fs';
import { getLastCircuitQualifying } from '../../src/api/jolpica';
import { cutRatios, parseLap } from '../../src/lib/qualiProjection';

const count = JSON.parse(readFileSync('tests/fixtures/losail-qualifying-count.json', 'utf8'));
const tail = JSON.parse(readFileSync('tests/fixtures/losail-qualifying-tail.json', 'utf8'));

describe('last qualifying at a circuit', () => {
  afterEach(() => vi.unstubAllGlobals());
  it("finds Lusail 2025 (Jolpica's real data) and its ratios", async () => {
    vi.stubGlobal('fetch', vi.fn(async (url: string) => {
      const body = url.includes('limit=1') ? count : url.includes('limit=60') ? tail : { MRData: { total: '0' } };
      return new Response(JSON.stringify(body), { status: 200, headers: { 'content-type': 'application/json' } });
    }));
    const h = (await getLastCircuitQualifying('losail', 2026))!;
    expect(h.season).toBe('2025');
    expect(h.results).toHaveLength(20);
    const r = cutRatios(h.results.map((x) => [parseLap(x.Q1), parseLap(x.Q2), parseLap(x.Q3)]), h.season)!;
    // 2025: pole 1:19.387; fastest Q1 and the 10th-placed Q1 and Q2 times come from the same data.
    expect(r.poleOverQ1Best).toBeGreaterThan(0.98);
    expect(r.poleOverQ1Best).toBeLessThan(1);
    expect(r.q2CutOverQ1).toBeLessThan(1);
  });
});
