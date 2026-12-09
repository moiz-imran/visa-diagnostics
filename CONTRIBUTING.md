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

Use [Conventional Commits](https://www.conventionalcommits.org) for commits and PR titles: a type, then a short lowercase imperative subject. For example: `feat: add drop-anything document intake with auto-sorting and extraction`. Pull requests are squash-merged, so the PR title becomes the commit on `main`. CI fails a PR whose title is not a Conventional Commit.

## Releases

[release-please](https://github.com/googleapis/release-please) keeps a release PR open. Each merged `fix:` PR adds a patch release to it, `feat:` a minor release, and `feat!:` or a `BREAKING CHANGE:` footer a major release. The release PR updates `CHANGELOG.md` and the version in `package.json`, `package-lock.json` and `static/manifest.json`. Merging it tags the version, publishes the GitHub release and attaches the extension zip.

release-please opens the release PR with a one-hour token from a GitHub App, so CI runs on it like on any other PR. The app is installed only on the repositories that use release-please, with read and write access to Contents, Issues and Pull requests. Its Client ID is the `RELEASE_APP_CLIENT_ID` Actions variable, and its private key is the `RELEASE_APP_PRIVATE_KEY` Actions secret. Without the variable, release-please falls back to `GITHUB_TOKEN`, and the required checks do not run on the release PR.

## Review

The maintainer reviews every pull request. CI must pass before merge. Pull requests are squash-merged.
