# Chrome Web Store submission: copy and answers

Paste these into the Developer Dashboard. Fields marked **[YOU]** need your input.

---

## Store listing tab

**Name:** Visa Diagnostics

**Summary** (max 132 characters):

> Drop in your visa documents once. Get them sorted, checked against each country's requirements, and ready on visa websites.

**Category:** Productivity → Tools
**Language:** English

**Description:**

> A visa application isn't a form. It's a case you have to make. Visa Diagnostics helps you prepare that case properly, especially if you need a visa for almost every trip.
>
> DROP EVERYTHING. IT SORTS ITSELF.
> Add a zip, a whole folder, or loose PDFs and photos. Visa Diagnostics recognises passports, CNIC, FRC, bank statements, payslips, NOC and employment letters, tax returns, bookings, insurance and more, even when files are called "scan001.pdf". Duplicates and junk files are skipped.
>
> YOUR PROFILE FILLS ITSELF IN
> Passport expiry, date of birth, statement period and balance, salary, joining date and travel dates are read from your own documents. You confirm them with one click instead of typing.
>
> FIX THE GAPS BEFORE AN OFFICER FINDS THEM
> See which documents are missing for your destination, which are out of date, and where names don't match your passport. A transparent readiness rating shows how prepared your file is and which fixes matter most.
>
> READY ON APPOINTMENT DAY
> When you open a supported visa website, a panel slides in with every document ready to open or save for upload.
>
> Supported destinations: Schengen area, United Kingdom, United States, Canada, Australia, United Arab Emirates.
> Supported sites include VFS Global, TLScontact, BLS International, GOV.UK, the US CEAC and appointment sites, IRCC, ImmiAccount and ICP.
>
> PRIVATE BY DESIGN
> Your documents stay in your browser. No account, no servers, no tracking. Optional: add your own Anthropic API key to have Claude read photos and scanned PDFs and review your whole file. Nothing is sent unless you turn this on.
>
> Important: the readiness rating is a preparation aid based on common refusal reasons. It is not a guarantee or legal advice, and it is not affiliated with any embassy, government or visa service provider. Every application is decided by the relevant authorities.

**Graphics** (in `store-assets/`):

| Asset                       | File                                       | Required   |
| --------------------------- | ------------------------------------------ | ---------- |
| Store icon 128×128          | `static/icons/icon128.png`                 | Yes        |
| Screenshots 1280×800        | `store-assets/screenshot-1…4.png`          | At least 1 |
| Small promo tile 440×280    | `store-assets/promo-small-440x280.png`     | Yes        |
| Marquee promo tile 1400×560 | `store-assets/promo-marquee-1400x560.png`  | Optional   |
| Promo video                 | YouTube link to the product film **[YOU]** | Optional   |

**Official URL / homepage:** **[YOU]** (optional)
**Support URL:** **[YOU]**, for example the GitHub issues page

---

## Privacy practices tab

**Single purpose:**

> Visa Diagnostics helps a user prepare a visa application: it organises the user's own supporting documents, checks them against the destination's usual requirements, gives a readiness rating of how complete and strong the application is, and shows those documents in a panel on visa application websites.

**Permission justifications:**

| Permission                                                                                           | Justification                                                                                                                                                                  |
| ---------------------------------------------------------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------ |
| `storage`                                                                                            | Saves the user's profile answers, settings and review results locally in the browser.                                                                                          |
| `unlimitedStorage`                                                                                   | Visa files are large (passport and ID scans, multi-page bank statements). Documents are kept locally in IndexedDB, and the default quota is not enough for a full application. |
| `activeTab`                                                                                          | When the user clicks the toolbar button on a supported visa website, it opens or closes the documents panel on that tab.                                                       |
| `scripting`                                                                                          | Injects the documents panel into a supported visa website tab that was already open before the extension was installed, when the user clicks the toolbar button.               |
| Host permission `https://api.anthropic.com/*`                                                        | Optional. Only used if the user adds their own Anthropic API key: documents the extension can't read locally, and full reviews the user requests, are sent to Anthropic's API. |
| Content script hosts (VFS Global, TLScontact, BLS, GOV.UK, CEAC, IRCC, ImmiAccount, ICP and similar) | Shows the user's documents panel on visa application websites so they can attach the right files. The extension does not read or modify page content on these sites.           |

**Are you using remote code?** No. All JavaScript, including pdf.js and the Anthropic SDK, is bundled in the package.

**Data usage:** tick the following, since the extension handles them, and documents are sent to Anthropic when the user opts in:

- [x] Personally identifiable information (name, date of birth, passport and ID numbers)
- [x] Health information (polio vaccination certificate, travel insurance)
- [x] Financial and payment information (bank statements, salary, tax returns)
- [x] Authentication information (the user's own Anthropic API key, stored locally)
- [ ] Personal communications
- [ ] Location
- [ ] Web history
- [ ] User activity
- [ ] Website content

**Certify all three:**

- [x] I do not sell or transfer user data to third parties, outside of the approved use cases
- [x] I do not use or transfer user data for purposes that are unrelated to my item's single purpose
- [x] I do not use or transfer user data to determine creditworthiness or for lending purposes

**Privacy policy URL:** **[YOU]**. Publish `docs/privacy-policy.md` first (see below).

---

## Distribution tab

- **Visibility:** start with **Unlisted** to test with real users via a direct link, then switch to Public.
- **Regions:** all regions, or start with Pakistan, UAE, UK and other places your users live.

---

## Before you submit

- [x] Approval baselines sourced from published statistics (see README). Still to check: open the UK (Home Office visitor tables) and Schengen (European Commission dataset) sources yourself to confirm the "via reports" figures, and decide whether to keep UAE, which has no official data.
- [ ] Fill in `[DATE]` and `[CONTACT EMAIL]` in `docs/privacy-policy.md`, then publish it. For example, enable GitHub Pages on the repository (Settings → Pages → deploy from branch, `/docs` folder) and use the page URL.
- [ ] Click every panel tab (Documents, Why, Improve, AI review) on a real visa site with many documents loaded. Recheck after the merge of the readiness demo branch: the AI review tab now opens the dashboard confirmation instead of reviewing inline.
- [ ] If you have an API key, test reading one photo and one AI review against the real API.
- [ ] Run `npm run package` and upload `release/visa-diagnostics-<version>.zip`.
- [ ] For each later update, bump `version` in `package.json` before packaging. The Store rejects a version it has already seen.
