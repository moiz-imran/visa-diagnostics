# Contributing

## Prerequisites

- Node 22.13 or later (Node 20 fails: it has no `Promise.withResolvers`)
- Chrome 119 or later to run the extension

## Setup

```bash
npm ci
npm run build    # writes dist/
```

Load `dist/` with **Load unpacked** in `chrome://extensions`. `npm run watch` rebuilds on change.

## Before you open a pull request

Run these. CI runs the same checks on Node 22 and 26.

```bash
npm run lint
npm run format:check   # npm run format fixes it
npm test
npm run build
```

If you change UI, the manifest, messaging or storage, do the Chrome checks in [`AGENTS.md`](AGENTS.md) and say in the pull request which ones you skipped.

Never commit real documents (passports, bank statements, payslips, ID cards) or API keys. Tests run offline and use only the fictional SAMPLE files from `src/lib/demo/sample.js`.

## Commit messages

One imperative sentence, capitalised, no prefix. For example: `Add drop-anything document intake with auto-sorting and extraction`.

## Review

The maintainer reviews every pull request. CI must pass before merge. Pull requests are squash-merged.
