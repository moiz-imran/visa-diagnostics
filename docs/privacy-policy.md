# Visa Diagnostics: Privacy Policy

_Last updated: 6 December 2026_

Visa Diagnostics is a Chrome extension that helps you organise the documents for a visa application, check them against a destination's usual requirements, and see a readiness rating of how prepared your application is. This policy explains what the extension does with your information.

**In short:** your documents and details stay in your own browser. We do not run servers, collect analytics, or receive your data. The only time anything leaves your browser is if you choose to turn on the optional Claude features with your own Anthropic API key.

## What the extension stores

The extension stores the following **only in your browser**, using Chrome's extension storage and IndexedDB:

- **Documents you add**, such as passport scans, ID cards, bank statements, payslips, employment letters, tax returns, bookings and insurance.
- **Details read from those documents**, such as dates, names, balances and salary figures.
- **Your profile answers**, such as your trip dates, employment and travel history.
- **Settings**, including your Anthropic API key if you add one, and the results of any AI reviews you run.

This data is not synced to your Google account and is not sent to us. We, the developers, cannot see it.

## When data leaves your browser

**Without an API key, nothing leaves your browser.** Documents are read and sorted on your device.

**With an Anthropic API key (optional),** the extension sends data directly from your browser to Anthropic's API (`api.anthropic.com`) in two situations:

1. **Reading documents.** When you add a document that the extension can't read on its own (for example a photo or a scanned PDF), the dashboard lists it and asks first. Only after you confirm is it sent to Anthropic so it can be identified and its key details extracted. Only the file name goes with it, not its folder path.
2. **AI review.** When you click "Review my documents with Claude" and confirm, your profile answers and the documents relevant to the selected destination are sent for a review.

These requests use your own API key and are subject to [Anthropic's privacy policy](https://www.anthropic.com/legal/privacy) and the terms of your Anthropic account. They do not pass through any server of ours. While the sample applicant is loaded, nothing is sent.

## What we do not do

- We do not sell, rent or share your data.
- We do not use your data for advertising, creditworthiness or lending decisions, or any purpose unrelated to preparing your visa application.
- We do not include analytics, tracking or third-party advertising code.
- We do not load or run remote code.

## Websites the extension runs on

On supported visa application websites (for example VFS Global, TLScontact, BLS International, GOV.UK visa pages, the US CEAC and appointment sites, IRCC, Australian ImmiAccount and UAE ICP), the extension shows a panel with your documents. It does not read, record or change the content of those websites, and it does not fill in or submit forms for you.

## Keeping and deleting your data

Your data stays until you delete it. You can:

- delete individual documents from the dashboard,
- delete everything with **Settings → Delete all my data**, or
- uninstall the extension, which removes all of its stored data from Chrome.

## About the readiness rating

The readiness rating is a preparation aid based on common refusal reasons and published statistics. It does not predict the decision, and it is not a guarantee or legal advice. Embassies and consulates decide every application individually.

## Children

The extension is not intended for use by children under 13.

## Changes

If this policy changes, the updated version will be published at this address with a new "Last updated" date.

## Contact

Questions about this policy: moiz.imran@tintash.com
