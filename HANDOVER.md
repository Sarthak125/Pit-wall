# Pit Wall handover

Written on 5 December 2026, when work moved from a Claude Code cloud session to a session on the owner's Mac. Everything below was checked against the repository and GitHub on that date.

## What the project is

Pit Wall is an unofficial Formula 1 dashboard, built as an installable web app (PWA). It has live timing with a track map, FIA race control messages, team radio, standings, a calendar, race and circuit pages, driver and team cards, a favourite driver and team, sign-in, admin tools and phone notifications. It runs in a laptop or phone browser, installs like an app, and also ships as an Android app (a Trusted Web Activity).

- Live site: https://sarthak125.github.io/Pit-wall/
- Stack: Vite, React 19, TypeScript, TanStack Query, hash routing. Data comes from Jolpica (Ergast successor) and OpenF1, with copies of both published alongside the site. Accounts, roles, feedback and notifications run on Supabase.
- Current version: 1.1.0 (tags `v1.0.0`, `v1.0.1`, `v1.1.0`). Fixes since then are listed under [Unreleased] in `CHANGELOG.md`.
- More detail: `README.md`, and `docs/` (FEATURES, DEVELOPMENT, DATA, DESIGN, SIGN-IN, NOTIFICATIONS).

## Repositories

| Repository | What it is |
|---|---|
| [Sarthak125/Pit-wall](https://github.com/Sarthak125/Pit-wall) | This project. Public. The old cloud clone used the address `https://github.com/Sarthak125/sarthak125`, which GitHub redirects here. Use the `Pit-wall` address for new clones. |
| [Sarthak125/Sarthak125.github.io](https://github.com/Sarthak125/Sarthak125.github.io) | The root site `https://sarthak125.github.io/`. It only holds `.well-known/assetlinks.json` (so the Android app opens without an address bar) and a page that forwards to Pit Wall. Source copies live in `android/site-root/` here. |

## Branches

| Branch | Tip | What is on it |
|---|---|---|
| `main` | this commit | The live site. Every push runs the deploy workflow. Includes v1.1.0 plus the Unreleased fixes. |
| `launch-posts` | `3c90785` | The three Instagram launch posts in `instagram/launch-posts/` (slides, `out/CAPTIONS.txt`, source screenshots, build scripts). Not merged into main on purpose. Not posted yet. |
| `docs-wording` | `bce63fa` | A docs wording change that is already in main (same change, different commit). Nothing to merge. Safe to delete. |
| `quali-knockout` | `eb38f8b` | An early version of the qualifying knockout projection. The feature shipped in main in a later form. Nothing to merge. Safe to delete after a look. |

All other branches from the cloud session were merged into main and have already been deleted on GitHub. Nothing was left unpushed.

## Links from the cloud session

These are Claude artifacts on the owner's claude.ai account. They are private to that account; a link here does not give anyone else access.

| Artifact | Link |
|---|---|
| F1 Dashboard Design (design canvas, about 98 boards of screens, cards and features) | https://claude.ai/artifact/UgpQJAyUaffXnHjuGgJke8 |
| Pit Wall Driver Cards (driver card preview page) | https://claude.ai/artifact/U1aYcWh8Rr7mBUmntE8KhK |

Other useful links:
- Actions (deploy and release runs): https://github.com/Sarthak125/Pit-wall/actions
- Releases: https://github.com/Sarthak125/Pit-wall/releases
- Instagram: https://www.instagram.com/pitwall.dash/ (public Creator account, name Pit Wall, bio and link to the live site set; 0 posts at handover)

## Environment settings

Names only. No values are recorded here, and none should ever be committed.

**Claude Code cloud environment ("Default", personal).** Network access unrestricted, so there is no allowed-hosts list. No environment variables, no setup script, no network secrets. Nothing from it needs to be copied to the Mac.

**GitHub repository settings (Pit-wall).**
- Pages source: GitHub Actions.
- Actions variables (optional; `deploy.yml` has public fallbacks): `SUPABASE_URL`, `SUPABASE_ANON_KEY`, `SUPABASE_PROVIDERS`.
- No Actions secrets are used.

**Build-time variables (Vite).** `BASE_PATH` (`/Pit-wall/` on GitHub Pages, `/` by default), `VITE_SUPABASE_URL`, `VITE_SUPABASE_ANON_KEY`, `VITE_SUPABASE_PROVIDERS`, `VITE_JOLPICA_BASE`, `VITE_OPENF1_BASE`. The Supabase URL and anon (publishable) key are public by design.

**Supabase.**
- Migrations `supabase/migrations/0001` to `0006` have been run on the production project.
- Edge Function `push` reads `SUPABASE_URL` and `SUPABASE_SERVICE_ROLE_KEY` (provided by Supabase itself) and `PITWALL_PUSH_NO_SERVE` (tests only). Its VAPID signing keys are generated on first run and kept in the database.
- Google sign-in: the OAuth client ID and secret are stored only in Supabase (Authentication, Providers, Google). Setup steps are in `docs/SIGN-IN.md`.

**Rules that must hold.** Never commit or paste into chat the Supabase service role or secret key, the Google client secret, or the VAPID private key.

## How to run, build and test

Node 22 (the version CI uses).

```bash
npm ci
```
```bash
npm run dev
```

Production-like build (as GitHub Pages serves it):

```bash
BASE_PATH=/Pit-wall/ npm run build
```

Checks (all run in CI before every deploy):

```bash
npm test
```
```bash
npm run lint
```
```bash
npx tsc --noEmit -p tsconfig.app.json && npx tsc -p tests/tsconfig.json --noEmit
```

End-to-end tests replay recorded API data (`tests/fixtures/api.har.zip`) with the clock fixed at 2026-11-22T08:00Z. Build with the test Supabase values first, then run Playwright (`npx playwright install chromium` once). The full run takes about 10 minutes; at handover it was 241 passed and 1 skipped.

```bash
VITE_SUPABASE_URL=https://pitwall-test.supabase.co VITE_SUPABASE_ANON_KEY=test-public-key-not-a-real-project npm run build
```
```bash
npm run test:e2e
```

A check against the live site: `node tests/live/check-live.cjs https://sarthak125.github.io/Pit-wall/ live-check`.

**Deploying.** Pushing to `main` runs `.github/workflows/deploy.yml`: tests, then fresh data copies, then publish to GitHub Pages. After it passes, `release.yml` tags and publishes any numbered `CHANGELOG.md` version that has no tag yet.

**Working conventions used so far.**
- Build on a branch, test, show screenshots, push the branch.
- "Deploy it" means fast-forward `main` to the branch (check first that no deploy is running and that main is an ancestor).
- "Release it" means turn [Unreleased] in `CHANGELOG.md` into a numbered, dated version and bump `package.json` and `package-lock.json`.
- "Update the README and design canvas" means CHANGELOG [Unreleased] plus `docs/`, the README only for headline features, and regenerating the canvas boards.

## Open tasks

1. **Post the three Instagram launch posts** from the `launch-posts` branch, in order 1, 2, 3, each as one carousel with the crop set to Original or 4:5 (not square), and the captions from `instagram/launch-posts/out/CAPTIONS.txt`.
   - **Post 3 (the fight for P3) must be live before 13:00 UTC on Sunday 6 December 2026**, when the Abu Dhabi Grand Prix starts. After the race its numbers are out of date and it should not be posted as is.
   - A suggested session card, "Post Pit Wall launch carousels to Instagram", may be waiting in the Claude desktop app. If you use it, don't also post by hand, or the posts will be doubled.
2. **Instagram account security:** turn on two-factor authentication for @pitwall.dash (Accounts Center, Password and security). Adding a recovery phone number is optional.
3. **After the Abu Dhabi race (optional):** a results post with the final standings, built the same way as post 3.
4. **Cut a release when wanted:** [Unreleased] in `CHANGELOG.md` has fixes waiting (layout shift on load, Tap or Click wording, 320 px top bar and toolbar, faint rows for drivers who are out, the 58/57 lap counter, the Top riser ribbon, lazy loading of the Team of the weekend strip).
5. **Phone performance:** the first load on phones is still slow (Lighthouse mobile at the last run: Dashboard 73, Live Timing 61, Drivers 65; largest content paint 3.7 to 5.9 s). Total blocking time also looked higher after the layout-shift work; re-run Lighthouse to confirm before changing anything.
6. **Check on a real phone:** in a Playwright phone emulation, the Drivers page hint said "Click a card to turn it over" instead of "Tap". The earlier 10-device check passed, so this may only be the emulation; confirm on a real iPhone and Android phone.
7. **Google client secret:** it was visible in a screenshot earlier in the project. If it hasn't been rotated yet, add a new secret in Google Cloud, update Supabase, then delete the old one (steps in `docs/SIGN-IN.md`).
8. **Tidy branches:** delete `docs-wording` and `quali-knockout` on GitHub when convenient.
9. **Deferred, only if wanted:** moving the site to a GitHub organization (for example `pitwall-dash.github.io`). It would need changes to the base path, Supabase and Google sign-in URLs, the push function's contact address, the Android app's host, and the Instagram link, and existing installs would lose their saved settings.
