# Security policy

## Supported versions

Only the `main` branch is supported. Fixes are not backported.

## Reporting a vulnerability

Report vulnerabilities privately through GitHub: open the **Security** tab and click **Report a vulnerability**, or go to <https://github.com/moiz-imran/visa-diagnostics/security/advisories/new>. Do not open a public issue.

The maintainer replies within 7 days.

## Scope

This extension stores identity and financial documents in the browser and can send them to Anthropic with the user's API key. These count as vulnerabilities:

- a website, content script or other extension can read stored documents, the profile or the API key;
- data is sent to Anthropic, or anywhere else, without the user's confirmation on the dashboard;
- data is sent while the sample applicant is loaded (demo mode);
- file names, document text or AI output are rendered as HTML;
- a zip or PDF can crash or hang the dashboard past the intake limits.

Wrong readiness bands, wrong refusal statistics and wrong document checklists are bugs, not vulnerabilities. Open an issue for them.
