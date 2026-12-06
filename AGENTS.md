# AGENTS.md

## What this is

Visa Diagnostics is a Chrome extension (Manifest V3) for Pakistani passport holders applying for short-stay visas. It stores the user's visa documents locally, sorts and reads them offline, shows a rule-based readiness band with a checklist, and opens a side panel on known visa websites. Optional AI features (intake of unclear files and a full file review) call the Anthropic API from the browser with the user's own key.

## Layout

| Path                                                               | Purpose                                                                                                |
| ------------------------------------------------------------------ | ------------------------------------------------------------------------------------------------------ |
| `static/manifest.json`                                             | MV3 manifest: permissions, content-script match patterns, icons                                        |
| `build.mjs`                                                        | esbuild bundling into `dist/`, copies static files                                                     |
| `package.mjs`                                                      | Builds and zips `dist/` into `release/` for the Chrome Web Store                                       |
| `src/background.js`                                                | Service worker: toolbar button, storage access level, messages (`vd:*`)                                |
| `src/content.js`                                                   | Runs on visa sites, injects the panel as an iframe in a closed shadow root                             |
| `src/panel/`                                                       | Side panel UI (runs inside other websites' pages, so it never asks for upload consent)                 |
| `src/options/`                                                     | Dashboard: intake, labels, profile, settings, AI consent screens                                       |
| `src/ui.css`                                                       | Shared styles                                                                                          |
| `src/lib/scoring.js`                                               | Readiness bands from sourced baselines, next-band fixes, impact levels, missing-required warning       |
| `src/lib/readiness-ui.js`                                          | Band meter, next-step line and impact chips shared by panel and dashboard                              |
| `src/lib/destinations.js`                                          | Document catalog and per-destination checklists                                                        |
| `src/lib/sites.js`                                                 | URL to destination detection                                                                           |
| `src/lib/storage.js`                                               | IndexedDB documents, `chrome.storage.local` wrappers, demo-mode guard, review validation               |
| `src/lib/ai-review.js`                                             | AI file review (Anthropic SDK, structured JSON output)                                                 |
| `src/lib/files.js`                                                 | Turns stored files into API content blocks                                                             |
| `src/lib/intake/`                                                  | Drop-anything intake: `unpack`, `classify`, `extract`, `pdf-text`, `suggest`, `pipeline`, `ai-extract` |
| `src/lib/demo/sample.js`                                           | Fictional sample applicant and SAMPLE PDFs, generated in the dashboard when the sample is loaded       |
| `src/lib/dom.js`                                                   | `h()` element builder (text only, never HTML)                                                          |
| `test/`                                                            | Vitest unit tests                                                                                      |
| `docs/demo.md`                                                     | Steps to record a demo with the sample applicant                                                       |
| `release-please-config.json`, `.release-please-manifest.json`      | release-please config. See "Releases" in `CONTRIBUTING.md`                                             |
| `.github/workflows/`                                               | `ci.yml`, `pr-title.yml`, `release.yml` (release PR, zip on each GitHub release), `scorecard.yml`      |
| `docs/store-listing.md`, `docs/privacy-policy.md`, `store-assets/` | Chrome Web Store copy, privacy policy and images                                                       |
| `dist/`                                                            | Build output. Generated, git-ignored                                                                   |

## Commands

| Task         | Command                | Notes                                                      |
| ------------ | ---------------------- | ---------------------------------------------------------- |
| Install      | `npm install`          | Needs network (npm registry)                               |
| Build        | `npm run build`        | Writes `dist/`. Load it unpacked in `chrome://extensions`  |
| Watch        | `npm run watch`        | Rebuilds on change. Runs until stopped                     |
| Test         | `npm test`             | `vitest run`. Offline, no key                              |
| Lint         | `npm run lint`         | oxlint (`.oxlintrc.json`). Warnings fail the run           |
| Format       | `npm run format`       | oxfmt (`.oxfmtrc.json`) rewrites files in place            |
| Format check | `npm run format:check` | Fails on unformatted files. CI runs this                   |
| Package      | `npm run package`      | Builds and writes `release/visa-diagnostics-<version>.zip` |

There is no typecheck. CI (`.github/workflows/ci.yml`) runs lint, format check, test and build on Node 22 and 26 (`engines` in `package.json` is `>=22.13`). Node 20 fails: it has no `Promise.withResolvers`.

Running the extension needs Chrome. AI intake and AI review need the user's Anthropic API key and network, and they cost money on that key. No command in this repo calls the API.

## Conventions

- Plain JavaScript, ES modules (`"type": "module"`), no TypeScript. esbuild bundles each entry to an IIFE for `chrome119`. Keep `target` in `build.mjs` and `minimum_chrome_version` in `static/manifest.json` equal.
- Import pdf.js only from `pdfjs-dist/legacy/build/`, and copy the worker from there too. The legacy build polyfills newer JavaScript, but not `Promise.withResolvers`, so Chrome 119 is the minimum.
- No UI framework. Build DOM with `h()` from `src/lib/dom.js`. The only `innerHTML` is the static shadow-root template in `src/content.js`. Never use it for file names, user data or AI output.
- camelCase for functions and variables, UPPER_SNAKE for module constants (`LIMITS`, `DOC_TYPES`). File names are lowercase with hyphens.
- Library modules in `src/` start with a short comment that says what the file does. Comments explain why, not what.
- Tests live in `test/*.test.js` and use Vitest (`test`, `beforeEach`) with `node:assert/strict`. Tests that touch Chrome APIs stub `globalThis.chrome` (see `test/demo.test.js`).
- Runtime dependencies are only `@anthropic-ai/sdk`, `fflate` and `pdfjs-dist`. Dev dependencies: `esbuild`, `oxlint` and `oxfmt` (pinned to an exact version, because its output can change before 1.0).
- Commit messages and PR titles: Conventional Commits with a short lowercase imperative subject (for example `feat: add drop-anything document intake with auto-sorting and extraction`). The squash commit takes the PR title, and release-please reads it to pick the next version.
- Pick the PR type by what users get. `fix:` releases a patch, `feat:` a minor version, and `feat!:` or a `BREAKING CHANGE:` footer a major version. Use `docs:`, `test:`, `refactor:`, `ci:` or `chore:` for changes users do not get. These start no release. CI (`.github/workflows/pr-title.yml`) fails a PR whose title is not a Conventional Commit.
- Do not edit the version in `package.json`, `package-lock.json` or `static/manifest.json`, or `CHANGELOG.md`, by hand. The release PR from release-please updates them.
- Users see a readiness band, never a percentage. Never describe it, or any AI output, as a chance or probability of approval. The only percentage shown is the published refusal rate, with its source.

## Rules

- Never commit real documents: passports, bank statements, payslips, ID cards or any personal file. The only document fixtures are the fictional SAMPLE PDFs generated by `src/lib/demo/sample.js`.
- Never use a real API key or real documents in tests. Tests must run offline. Stub `fetch` or `chrome` instead of calling a service.
- Do not run AI intake or AI review yourself. Both send documents to Anthropic on the user's key.
- Keep every upload to Anthropic behind an explicit user confirmation on an extension page (the dashboard), never inside the panel iframe.
- Keep demo mode closed to the network. While `sampleData` is set, `assertNotDemo()` must run in every code path that sends to Anthropic or adds real files.
- Keep `chrome.storage` limited to trusted contexts. The content script gets data only through service-worker messages.
- Do not edit `dist/` or `node_modules/`. Do not add runtime dependencies without the owner's approval.
- Do not edit, link or describe `.review/`. It is git-ignored.
- Releases, Chrome Web Store uploads and changes to repo visibility are for the owner only.

## Verify a change

1. `npm run lint` passes. Fix the code instead of disabling a rule. A disable needs a one-line reason at that line.
2. `npm run format:check` passes. Run `npm run format` to fix it.
3. `npm test` passes.
4. `npm run build` finishes without errors.
5. If you changed UI, the manifest, messaging or storage, do the relevant Chrome checks below and say which ones you did not do.

### Chrome-only checks

Load `dist/` unpacked in `chrome://extensions`, then:

1. **Review consent.** In the panel, AI review tab, click "Review my documents with Claude". A dashboard tab opens with the review card and file list. After Send, the panel's AI tab updates. Cancel clears the `#review=` hash.
2. **Intake consent.** With a key saved, drop a photo or an oddly named scan. "Send N files to Claude?" lists it. No request appears in DevTools Network before you click. "Not now" leaves it in "What are these?".
3. **Storage access.** On a visa site, in the content-script console context, `chrome.storage.local.get(null)` throws or returns nothing. Auto-open still follows the setting.
4. **Demo.** Load the sample. File buttons are disabled, the panel AI tab shows the "off" notice, a saved real review is hidden. Clear restores it. Interrupt a sample load, reopen the dashboard, and Clear removes the partial files.
5. **Match patterns.** The panel auto-opens on `https://www.gov.uk/standard-visitor` and not on `https://www.gov.uk/browse/tax`.

## More docs

- [`README.md`](README.md): features, intake, how the readiness rating works, baselines, store release, privacy.
- [`docs/demo.md`](docs/demo.md): recording a demo with the sample applicant.
