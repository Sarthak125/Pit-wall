import { describe, expect, it } from 'vitest';
// @ts-expect-error plain JavaScript script without types
import { changelogVersions, versionTargets } from '../../scripts/release.mjs';

const md = `# Changelog

## [Unreleased]

Nothing yet.

## [1.1.0] - 2026-12-01

### Added

- Something new. See [docs/FEATURES.md](docs/FEATURES.md#standings).

## [1.0.0] - 2026-11-29

- Everything before.

[Unreleased]: https://github.com/Sarthak125/Pit-wall/compare/v1.1.0...HEAD
[1.1.0]: https://github.com/Sarthak125/Pit-wall/releases/tag/v1.1.0
`;

describe('release script', () => {
  it('reads released versions with their notes, leaving out Unreleased and the link list', () => {
    const v = changelogVersions(md);
    expect(v.map((x: { version: string }) => x.version)).toEqual(['1.1.0', '1.0.0']);
    expect(v[0].date).toBe('2026-12-01');
    expect(v[0].notes).toContain('### Added');
    expect(v[0].notes).toContain('](https://github.com/Sarthak125/Pit-wall/blob/main/docs/FEATURES.md#standings)');
    expect(v[1].notes).toBe('- Everything before.');
  });
  it('points each version at the last commit that still had it', () => {
    const t = versionTargets([['a', '1.0.0'], ['b', '1.0.0'], ['c', '1.0.1'], ['d', '1.1.0'], ['e', '1.1.0']]);
    expect(t.get('1.0.0')).toBe('b');
    expect(t.get('1.0.1')).toBe('c');
    expect(t.get('1.1.0')).toBe('e');
  });
});
