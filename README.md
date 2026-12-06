# Visa Diagnostics

A Chrome extension that keeps your visa documents in your browser, checks them against a destination's checklist and opens them in a side panel on visa websites.

[![CI](https://github.com/moiz-imran/visa-diagnostics/actions/workflows/ci.yml/badge.svg)](https://github.com/moiz-imran/visa-diagnostics/actions/workflows/ci.yml)
[![License: MIT](https://img.shields.io/badge/license-MIT-blue.svg)](LICENSE)
[![OpenSSF Scorecard](https://api.scorecard.dev/projects/github.com/moiz-imran/visa-diagnostics/badge)](https://scorecard.dev/viewer/?uri=github.com/moiz-imran/visa-diagnostics)

![The Visa Diagnostics panel on a visa application website, with the document checklist and a readiness band](store-assets/screenshot-3.png)

People who need a visa for almost every trip, starting with Pakistani passport holders, upload the same documents again and again. Each destination wants a slightly different set, and refusals often come from gaps that a checklist would catch. This extension sorts the documents once, shows what is missing for each destination and keeps the files at hand on the visa site.

The readiness band is an estimate to help you prepare. It does not predict the decision and is not legal or immigration advice. Embassies decide each case individually.

## What it checks

You drop all your visa documents in once (a zip, a folder or loose files, with no renaming or sorting). The extension sorts them, reads the key facts and fills in your profile. When you open a visa website (VFS Global, TLScontact, BLS, gov.uk, CEAC, IRCC, ImmiAccount, ICP), a panel slides in with:

- **Your documents**, checked against what that destination needs. Each file has _Open_ and _Save_ buttons, so you can attach it to the site's upload form.
- **A readiness band** (High risk, Needs work, Fair, Strong) and how many fixes it takes to reach the next band.
- **Why**: the published refusal rate for your destination, and every factor that moves your readiness, rated High, Medium or Low impact.
- **Improve**: the fixes that matter most, biggest first.
- **AI review** (optional, needs your Anthropic API key): Claude reads the documents and cross-checks them: names, dates, salary against bank credits, leave against trip dates, unexplained deposits.

Supported destinations: Schengen area, UK, US, Canada, Australia, UAE.

## Install from source

Needs Node 22.13 or later to build and test, and Chrome 119 or later to run (the PDF reader, the `pdfjs-dist` 6.4 legacy build, needs `Promise.withResolvers`).

```bash
npm ci
npm run build        # writes dist/
```

1. Open `chrome://extensions` and turn on **Developer mode**.
2. Click **Load unpacked** and select the `dist/` folder.
3. The dashboard opens. Fill in your trip and profile, then add documents.
4. Visit a visa site (for example `https://visa.vfsglobal.com/pak/en/deu/`) and the panel opens on its own. On any other page, click the toolbar icon to open it.

**Just want to look?** Click **Try with a sample applicant** on the dashboard. It loads a fictional applicant and six synthetic documents (passport bio page, bank statement, salary slip, employer NOC, tax return, flight booking), all marked SAMPLE. They go through the same offline sorting and reading as your own files, with no API key and nothing sent anywhere. Some documents are missing on purpose, so the Improve list has something to show. **Clear sample data** removes it all. [`docs/demo.md`](docs/demo.md) has the steps for a screen recording.

## Configuration

All settings are on the dashboard:

- **Profile and trip**: destination, dates, employment, income, ties and travel history. Intake proposes values from your documents.
- **Anthropic API key** (optional): turns on AI intake and AI review. Each request is billed to your key.
- **Auto-open**: whether the panel opens on its own on visa sites.
- **Delete all my data** wipes documents, profile, settings and saved reviews.

## Drop-anything intake

The dashboard has a single drop zone. It accepts:

- **Zips**, including zips inside zips. `__MACOSX`, `.DS_Store` and similar junk is ignored. Size and file-count limits guard against zip bombs.
- **Whole folders**, by drag-and-drop or "Choose a folder". Folder names count as hints, so a photo in `Bank/` is treated as a bank document.
- **Loose PDFs and images.** Word files are skipped with a "save as PDF" note. Re-dropping a file you already added is detected by content hash.

Each file then goes through:

1. **Offline sorting** (`src/lib/intake/classify.js`): file and folder names, plus the PDF's text read with pdf.js, are matched against patterns for Pakistani documents (HBL/Meezan statements, NOC, FRC, Nikahnama, ITR/FBR and so on).
2. **Offline reading** (`src/lib/intake/extract.js`): passport expiry, date of birth and name from the machine-readable lines; statement period, months covered and closing balance; net salary; joining date; flight dates.
3. **Claude** (`src/lib/intake/ai-extract.js`, only with an API key): photos, scanned PDFs and anything the offline pass is unsure about. The dashboard lists these files first and sends them only after you confirm. Only the file name goes with each file, not its folder path. Claude returns the type and the same fields as structured JSON. It also detects PDFs that bundle several documents, so one scan can tick several checklist items. Large phone photos are shrunk before sending.
4. **"What are these?"**: anything still unclear is shown with a thumbnail and one-tap chips for the documents you're still missing.
5. **Profile auto-fill** (`src/lib/intake/suggest.js`): age, marital status, employment, years in job, salary, balance, tax filer, prior visas and trip dates are proposed from the documents. You untick anything wrong and press Apply.

The readiness rating also flags documents whose holder name doesn't match the passport.

## How the readiness rating works

`src/lib/scoring.js` is a transparent, rule-based model:

1. Start from a **baseline** approval rate for the destination (`baseApproval` in `src/lib/destinations.js`).
2. Add or subtract log-odds for each factor: employment and tenure, tax filing, income, funds compared with the estimated trip cost, family and property ties, travel history, previous refusals or overstays, trip length, missing or stale documents, passport validity and names that don't match the passport.
3. Convert back to a probability, clamped between 3% and 95%.
4. Show it as a **band**, never as a percentage: High risk (under 35%), Needs work (35–55%), Fair (55–75%), Strong (75% and up). Factors are labelled by their own weight: High (0.4 or more), Medium (0.2 or more), Low.

The only percentage users see is the published refusal rate for their destination, which is a sourced fact rather than a prediction.

The weights are judgement calls based on common refusal reasons. They are not trained on outcome data, which is why the output is a band rather than a precise number. Confidence is never shown as "high".

Whenever a required document is missing, a warning shows beside the band, whatever the band is.

### Baselines (Pakistani applicants, short-stay visit visas)

| Destination | Starting point                                                                                              | Period                | Source                                                     | Quality                    |
| ----------- | ----------------------------------------------------------------------------------------------------------- | --------------------- | ---------------------------------------------------------- | -------------------------- |
| Schengen    | 54.1% (45.9% refused)                                                                                       | 2025                  | European Commission short-stay visa statistics             | Official data, via reports |
| UK          | 57% granted                                                                                                 | year ending June 2026 | Home Office immigration statistics                         | Official data, via reports |
| US (B1/B2)  | 54.3% (45.65% refused)                                                                                      | FY2024                | State Department adjusted refusal rates                    | Official                   |
| Canada      | 49% (51% refused)                                                                                           | 2025                  | IRCC, **all nationalities** (no Pakistan figure published) | Proxy                      |
| Australia   | 56.9% granted                                                                                               | July 2024 – June 2025 | Home Affairs visitor visa programme report                 | Official                   |
| UAE         | 50% for a first-time solo applicant, with large boosts for families travelling together and repeat visitors | 2026                  | **No official data**. Visa agency reports only             | Agency                     |

Each entry in `src/lib/destinations.js` carries its source, period, link and quality, and the panel shows them in the "Why" tab. Weak data (proxy, none) caps the confidence label. Refresh the figures when new statistics are published, at least yearly.

### Known limits

- The weights are judgement calls, not trained on outcome data. Canada's baseline is an all-nationality proxy and the UAE's has no official source.
- Offline reading only knows common Pakistani document layouts. Photos and scans need an API key or a manual label.
- Only Pakistan as the origin country, and only short-stay visit visas.
- The panel offers files to save and attach. It does not fill in or submit forms.

## Privacy

- **Stays local.** Documents are stored in the extension's IndexedDB and the profile and settings in `chrome.storage.local` (`src/lib/storage.js`). Nothing is synced to your Google account. The extension has no server and no analytics.
- **API key.** Your Anthropic API key is saved in `chrome.storage.local` with the other settings, unencrypted, on this device only. It is sent only to `api.anthropic.com`, the one host the manifest allows (`static/manifest.json`).
- **Sent to Anthropic, and when.** Without an API key, nothing leaves the browser. With a key, two things go directly from your browser to `api.anthropic.com`, each only after you confirm on the dashboard:
  - AI intake (`src/lib/intake/ai-extract.js`): files the offline pass can't read, such as photos and scans. Only the file name goes with each file, not its folder path.
  - AI review (`src/lib/ai-review.js`): your profile answers, the checklist gaps and the documents relevant to the selected destination.

  Both confirmations run on the extension's own dashboard page, never inside a website.

- **Websites never see stored data.** Storage is limited to the extension's own pages (`TRUSTED_CONTEXTS` in `src/background.js`). The content script gets only the auto-open setting, through the service worker.
- **Demo mode sends nothing.** While the sample applicant is loaded, adding real files, AI intake and AI review are off, and saved reviews are hidden. `assertNotDemo()` runs in the code that sends requests, not only in the screens.
- Saved reviews from older versions (which showed an approval percentage or a score out of 100) are hidden. The panel offers to run the review again.

The store privacy policy is in [`docs/privacy-policy.md`](docs/privacy-policy.md).

## Development

| Task         | Command                |
| ------------ | ---------------------- |
| Build        | `npm run build`        |
| Watch        | `npm run watch`        |
| Test         | `npm test`             |
| Lint         | `npm run lint`         |
| Format       | `npm run format`       |
| Format check | `npm run format:check` |
| Package      | `npm run package`      |

`npm test` runs the scoring, intake (including the sample documents), site-detection, and demo-mode and privacy guard tests offline. CI runs lint, format check, tests and build on Node 22 and 26 for every pull request and push to `main`.

AI coding agents should read [`AGENTS.md`](AGENTS.md) first.

## Project layout

```
static/manifest.json        MV3 manifest, icons
src/background.js           toolbar button → toggle the panel on visa sites, else open the dashboard
src/content.js              detects visa sites, injects the panel (iframe in a closed shadow root)
src/panel/                  the side panel UI
src/options/                dashboard: profile, document upload, settings
src/lib/destinations.js     document catalog and per-destination checklists
src/lib/scoring.js          the readiness rating (bands, next-band fixes, missing-required warning)
src/lib/readiness-ui.js     band meter, next-step line and impact chips shared by panel and dashboard
src/lib/demo/sample.js      fictional applicant and SAMPLE PDFs for demo mode (generated when loaded)
src/lib/sites.js            URL → destination detection
src/lib/ai-review.js        optional Claude review (Anthropic SDK, structured JSON output)
src/lib/intake/             drop-anything intake: unpack, sort, read, AI intake, profile suggestions
src/lib/storage.js          IndexedDB + chrome.storage wrappers
test/                       Vitest unit tests
```

## Publishing to the Chrome Web Store

```bash
npm run package      # builds and writes release/visa-diagnostics-<version>.zip
```

Each GitHub release also has this zip attached, built by the release workflow.

- Store copy, the single-purpose statement, permission justifications and privacy-form answers are in [`docs/store-listing.md`](docs/store-listing.md), along with a pre-submission checklist.
- The privacy policy is in [`docs/privacy-policy.md`](docs/privacy-policy.md). Fill in the placeholders and publish it, for example with GitHub Pages from `/docs`.
- Screenshots (1280×800) and promo tiles (440×280 and 1400×560) are in [`store-assets/`](store-assets/).
- Bump `version` in `package.json` for every update. The build copies it into the manifest.

## Ideas for next steps

- Review the weights with people who prepare visa files for a living.
- A small backend proxy so users don't need their own API key (the biggest remaining source of hassle).
- Offline OCR for photos when there's no key.
- Per-country Schengen rules (each embassy's funds requirement and quirks).
- Drag documents from the panel straight into the site's upload fields.
- More origin countries (India, Bangladesh, Nigeria, …) with their own document catalogs.

## Contributing and security

See [`CONTRIBUTING.md`](CONTRIBUTING.md) and the [code of conduct](CODE_OF_CONDUCT.md). Report vulnerabilities privately as described in [`SECURITY.md`](SECURITY.md).

## License

[MIT](LICENSE)
