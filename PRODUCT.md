# Product

<!-- impeccable:product-schema 1 -->

## Platform

web

## Users

People who hold a passport that needs a visa for most trips, and who prepare their own applications. They do it at home, usually on a laptop. They hold a folder or zip of scans and photos, and the visa-centre website is open in another tab. They apply often, so the same documents come back trip after trip.

The content today is built for Pakistani passport holders: the document patterns, refusal statistics and checklists. The product must read as useful to any visa-needing passport holder, without claiming coverage it does not have.

## Product Purpose

- Take every visa document in one drop: zips, folders, loose PDFs and photos, with no renaming.
- Sort and read the documents locally, and check them against the chosen destination's checklist.
- Give a readiness rating and the fixes that matter most.
- Keep the documents at hand in a panel on the visa website, so the user can attach them to its upload form.

Success: the user arrives at the visa site with a complete, consistent file, and knows what is still weak before an officer sees it.

## Positioning

It runs where the application happens: a dashboard to prepare, and a panel on the real visa sites. It reads the user's own documents locally. It says plainly what an officer would question. It is not a generic checklist page and not an approval predictor.

## Operating Context

- **Surfaces:** the options-page dashboard (`src/options/options.html`) to prepare the file, and a side panel injected on supported visa websites (`src/panel/`).
- **Supported sites:** VFS Global, TLScontact, BLS, gov.uk, CEAC, IRCC, ImmiAccount and ICP.
- **Destinations:** Schengen area, UK, US, Canada, Australia and UAE.
- **Typical session:** the user prepares in the dashboard, then visits the visa site, where the panel opens on its own.
- **Demo:** "Try with a sample applicant" loads a fictional applicant and six SAMPLE documents.

## Capabilities and Constraints

- Chrome extension, Manifest V3, Chrome 119+. Plain JS modules built with esbuild. No framework.
- Shared stylesheet `src/ui.css`.
- The panel is injected into third-party pages. It must stay isolated from host styles and must not break the host page.
- Offline-first. Documents stay in IndexedDB, and settings stay in `chrome.storage.local`.
- AI review (Claude) is optional and needs the user's own API key. It sends documents only after the user confirms.
- Readiness bands: High risk, Needs work, Fair, Strong. Factor impact: High, Medium, Low.
- Never present the rating as a chance of approval, a prediction or legal advice.
- The user's own documents are sensitive (passports, bank statements). The UI must make clear what stays local and what is sent.

## Brand Commitments

None binding. The owner released the name styling, the green colour, the check-mark icon and the layout for redesign.

## Evidence on Hand

- Published refusal rates per destination, from the scoring data (`src/lib/destinations.js`).
- A fictional sample applicant and documents (`src/lib/demo/sample.js`).
- No testimonials, user counts or accuracy figures exist. Do not invent them.

## Product Principles

1. **Say what an officer would see.** Give specific, plain findings, never vague reassurance.
2. **Local by default.** Show what is sent, and when, at the point where it happens.
3. **Next fix first.** The most useful fix is always visible.
4. **Honest estimate.** The rating guides preparation. It never promises an outcome.
5. **Out of the way on the visa site.** The panel helps the upload task and never competes with the host page.

## Accessibility & Inclusion

- Users read English as a second language. Use plain words and short labels.
- Meet WCAG 2.2 AA contrast and keyboard access.
- Never use colour alone for readiness: the bands carry words.
