/**
 * Publishes GitHub releases from CHANGELOG.md, and deletes branches already merged into main. Run by
 * .github/workflows/release.yml after each successful deploy, with GitHub's own token (GH_TOKEN) and the repository
 * checked out with full history.
 *
 * Releases: every `## [x.y.z] - date` section of the changelog without a `vx.y.z` tag yet becomes a tag and a release,
 * with that section as its notes. Each tag points at the last commit on main whose package.json still had that version
 * (so a version keeps pointing at what was deployed as it, even when the release is published later).
 *
 * Usage: node scripts/release.mjs <commit deployed> [--dry-run]
 */
import { execFileSync } from 'node:child_process';
import { readFileSync, writeFileSync, mkdtempSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';

const REPO_URL = 'https://github.com/Sarthak125/Pit-wall';
/** Never deleted, even when merged. */
const KEEP = new Set(['main', 'gh-pages']);

/** The changelog's released versions, newest first, each with its notes (links made absolute for the release page). */
export function changelogVersions(md) {
  const out = [];
  const re = /^## \[(\d+\.\d+\.\d+)\](?: - (\d{4}-\d{2}-\d{2}))?\s*$/gm;
  const heads = [...md.matchAll(re)];
  heads.forEach((m, i) => {
    const start = m.index + m[0].length;
    let end = i + 1 < heads.length ? heads[i + 1].index : md.length;
    // The link list at the bottom ("[1.0.0]: https://...") is not part of the last version's notes.
    const links = md.slice(start, end).search(/^\[[^\]]+\]: /m);
    if (links >= 0) end = start + links;
    const notes = md
      .slice(start, end)
      .trim()
      .replace(/\]\((?!https?:|#)([^)]+)\)/g, (_, path) => `](${REPO_URL}/blob/main/${path.replace(/^\.\//, '')})`);
    out.push({ version: m[1], date: m[2] ?? null, notes });
  });
  return out;
}

/**
 * The commit each version was last deployed from. `history` is main's first-parent history, oldest first, as
 * [sha, version] pairs; the newest commit carries the current version.
 */
export function versionTargets(history) {
  const target = new Map();
  for (let i = 0; i < history.length; i++) {
    const [sha, version] = history[i];
    const next = history[i + 1];
    if (!next || next[1] !== version) target.set(version, sha);
  }
  return target;
}

const git = (...args) => execFileSync('git', args, { encoding: 'utf8' }).trim();
const gh = (...args) => execFileSync('gh', args, { encoding: 'utf8', stdio: ['ignore', 'pipe', 'inherit'] }).trim();

function versionAt(sha) {
  try {
    return JSON.parse(git('show', `${sha}:package.json`)).version ?? null;
  } catch {
    return null;
  }
}

function main() {
  const [head, flag] = process.argv.slice(2);
  const dry = flag === '--dry-run';
  if (!head) throw new Error('Usage: node scripts/release.mjs <commit> [--dry-run]');

  // Releases.
  const tags = new Set(git('tag', '--list', 'v*').split('\n').filter(Boolean));
  const versions = changelogVersions(readFileSync('CHANGELOG.md', 'utf8'));
  const missing = versions.filter((v) => !tags.has(`v${v.version}`));
  if (missing.length) {
    // Only commits that changed package.json can change the version; the rest keep the one before them.
    const shas = git('rev-list', '--first-parent', '--reverse', head).split('\n');
    const changed = new Set(git('log', '--first-parent', '--format=%H', head, '--', 'package.json').split('\n'));
    let current = null;
    const history = shas.map((sha) => {
      if (changed.has(sha) || current == null) current = versionAt(sha);
      return [sha, current];
    });
    const targets = versionTargets(history);
    const dir = mkdtempSync(join(tmpdir(), 'notes-'));
    // Oldest first, so the newest release ends up marked as the latest.
    for (const v of [...missing].reverse()) {
      const sha = targets.get(v.version);
      if (!sha) {
        console.log(`v${v.version}: no commit on main has this version in package.json yet, skipped`);
        continue;
      }
      const file = join(dir, `${v.version}.md`);
      writeFileSync(file, v.notes || `Pit Wall ${v.version}.`);
      console.log(`v${v.version}: release at ${sha.slice(0, 7)}${dry ? ' (dry run)' : ''}`);
      if (!dry) gh('release', 'create', `v${v.version}`, '--target', sha, '--title', `Pit Wall ${v.version}`, '--notes-file', file);
    }
  } else {
    console.log('Every version in the changelog already has a release.');
  }

  // Branches already merged into main.
  git('fetch', '--prune', 'origin', '+refs/heads/*:refs/remotes/origin/*');
  const merged = git('branch', '-r', '--merged', head, '--format=%(refname:short)')
    .split('\n')
    .map((b) => b.replace(/^origin\//, ''))
    .filter((b) => b && b !== 'origin' && b !== 'HEAD' && !KEEP.has(b));
  for (const b of merged) {
    console.log(`Deleting merged branch ${b}${dry ? ' (dry run)' : ''}`);
    if (!dry) git('push', 'origin', '--delete', b);
  }
  if (!merged.length) console.log('No merged branches to delete.');
}

if (process.argv[1] && import.meta.url === new URL(`file://${process.argv[1]}`).href) main();
