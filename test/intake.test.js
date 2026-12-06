import { test } from "vitest";
import assert from "node:assert/strict";
import { zipSync, strToU8 } from "fflate";
import { classifyByName, classifyByText, combine } from "../src/lib/intake/classify.js";
import { extractFields, parseDate } from "../src/lib/intake/extract.js";
import { unpack, LIMITS } from "../src/lib/intake/unpack.js";
import { suggestProfile, nameMismatches, destinationFromCountry } from "../src/lib/intake/suggest.js";
import { normaliseExtraction } from "../src/lib/intake/ai-extract.js";
import { assess } from "../src/lib/scoring.js";

test("file names map to document types", () => {
  const cases = {
    "Passport scan.pdf": "passport",
    "passport_size_photo.jpg": "photo",
    "Old Passport 2015.pdf": "old_passports",
    "CNIC front back.jpg": "cnic",
    "FRC.pdf": "frc",
    "Nikahnama.pdf": "marriage_cert",
    "HBL Bank Statement Apr-Sep.pdf": "bank_statement",
    "Meezan stmt.pdf": "bank_statement",
    "Bank maintenance letter.pdf": "bank_letter",
    "Salary_Slip_Sept.pdf": "salary_slips",
    "NOC from employer.pdf": "employment_letter",
    "ITR 2025.pdf": "tax_return",
    "DS-160 confirmation.pdf": "application_form",
    "Booking.com confirmation.pdf": "hotel_booking",
    "PIA e-ticket.pdf": "flight_reservation",
    "Schengen Insurance.pdf": "travel_insurance",
    "UK visa copy.jpg": "prior_visas",
    "polio certificate.pdf": "polio_cert",
    "Cover Letter.pdf": "cover_letter",
    "BSc degree.pdf": "education_certificate",
    "Intermediate certificate.jpg": "education_certificate",
    "FSc result card.pdf": "education_certificate",
  };
  for (const [name, type] of Object.entries(cases)) assert.equal(classifyByName(name)?.type, type, name);
  assert.equal(classifyByName("IMG_2041.jpg"), null);
});

test("folder names are used when the file name says nothing", () => {
  const r = classifyByName("Visa/Bank Statement/IMG_2041.jpg");
  assert.equal(r.type, "bank_statement");
  assert.equal(r.source, "folder");
});

test("PDF text identifies documents", () => {
  const stmt = "Habib Bank Limited\nStatement of Account\nIBAN PK36HABB0000\nOpening Balance 1,200,000\nClosing Balance 2,450,000.00";
  assert.equal(classifyByText(stmt).type, "bank_statement");
  const noc =
    "To whom it may concern\nThis is to certify that Mr. Ali Khan is employed with ABC Ltd since 2019. He has been granted leave from 1 Dec 2026. We have no objection to his travel.";
  assert.equal(classifyByText(noc).type, "employment_letter");
  assert.equal(classifyByText("hello world"), null);
});

test("agreeing name and text increase confidence", () => {
  const a = combine(classifyByName("bank statement.pdf"), classifyByText("Statement of Account Opening Balance Closing Balance IBAN"));
  assert.equal(a.type, "bank_statement");
  assert.ok(a.confidence > 0.8);
});

test("dates in Pakistani formats", () => {
  assert.equal(parseDate("01/04/2026"), "2026-04-01");
  assert.equal(parseDate("1 Apr 2026"), "2026-04-01");
  assert.equal(parseDate("30-Sep-2026"), "2026-09-30");
  assert.equal(parseDate("April 1, 2026"), "2026-04-01");
  assert.equal(parseDate("2026-04-01"), "2026-04-01");
  assert.equal(parseDate("31/02/2026"), null);
});

test("bank statement period and balance", () => {
  const f = extractFields("Statement of Account\nPeriod: 01/04/2026 to 30/09/2026\nClosing Balance: PKR 2,450,000.00 CR", "bank_statement");
  assert.equal(f.periodStart, "2026-04-01");
  assert.equal(f.periodEnd, "2026-09-30");
  assert.equal(f.monthsCovered, 6);
  assert.equal(f.balance, 2450000);
  assert.equal(f.currency, "PKR");
});

test("passport machine-readable zone", () => {
  const mrz = "P<PAKKHAN<<ALI<AHMED<<<<<<<<<<<<<<<<<<<<<<<<\nAB12345674PAK9001019M3105014<<<<<<<<<<<<<<02";
  const f = extractFields(mrz, "passport");
  assert.equal(f.expiryDate, "2031-05-01");
  assert.equal(f.dateOfBirth, "1990-01-01");
  assert.equal(f.passportNumber, "AB1234567");
  assert.equal(f.holderName, "ALI AHMED KHAN");
});

test("salary slip and employment letter", () => {
  assert.equal(extractFields("Pay Slip September 2026\nGross Salary 300,000\nNet Pay Rs. 250,000", "salary_slips").monthlySalary, 250000);
  assert.equal(extractFields("Date of joining: 15 March 2021\nDated 01/10/2026", "employment_letter").jobStartDate, "2021-03-15");
});

test("unpack expands nested zips and skips junk", async () => {
  const inner = zipSync({ "Bank/statement.pdf": strToU8("%PDF-1.4 a") });
  const outer = zipSync({
    "Visa docs/passport.pdf": strToU8("%PDF-1.4 b"),
    "Visa docs/photo.JPG": strToU8("jpg"),
    "Visa docs/notes.docx": strToU8("docx"),
    "__MACOSX/Visa docs/._passport.pdf": strToU8("x"),
    "Visa docs/.DS_Store": strToU8("x"),
    "Visa docs/more.zip": inner,
  });
  const { files, skipped } = await unpack([{ file: new File([outer], "docs.zip", { type: "application/zip" }) }]);
  assert.deepEqual(files.map((f) => f.path).sort(), ["docs/Visa docs/more/Bank/statement.pdf", "docs/Visa docs/passport.pdf", "docs/Visa docs/photo.JPG"]);
  assert.equal(files.find((f) => f.path.endsWith("photo.JPG")).file.type, "image/jpeg");
  assert.equal(skipped.length, 1);
  assert.match(skipped[0].reason, /PDF/);
});

// Runs a test body with some LIMITS lowered, then restores them.
async function withLimits(patch, fn) {
  const saved = { ...LIMITS };
  Object.assign(LIMITS, patch);
  try {
    await fn();
  } finally {
    Object.assign(LIMITS, saved);
  }
}

test("zip entry budget is shared across nested archives", () =>
  withLimits({ maxZipEntries: 3 }, async () => {
    const inner = () => zipSync({ "a.pdf": strToU8("%PDF-1.4 a"), "b.pdf": strToU8("%PDF-1.4 b") });
    const outer = zipSync({ "one.zip": inner(), "two.zip": inner() });
    const { files, skipped } = await unpack([{ file: new File([outer], "docs.zip") }]);
    // 2 nested zips + 1 file reach the limit of 3. A fresh budget per zip would let all 4 files in.
    assert.equal(files.length, 1);
    assert.equal(skipped.filter((x) => /Too many files/.test(x.reason)).length, 1); // reported once per drop
  }));

test("zip byte budget is shared across nested archives", () =>
  withLimits({ maxTotalBytes: 2000 }, async () => {
    const pdf = (c) => strToU8(`%PDF-1.4 ${c.repeat(1200)}`);
    const outer = zipSync({ "one.zip": zipSync({ "a.pdf": pdf("a") }), "two.zip": zipSync({ "b.pdf": pdf("b") }) });
    const { files, skipped } = await unpack([{ file: new File([outer], "docs.zip") }]);
    // Each file fits alone. Together they pass the limit, so the second is refused before inflating.
    assert.deepEqual(
      files.map((f) => f.path),
      ["docs/one/a.pdf"],
    );
    assert.deepEqual(skipped, [{ path: "docs/two.zip/b.pdf", reason: "Upload size limit reached" }]);
  }));

test("an oversized zip is refused before it is read", () =>
  withLimits({ maxTotalBytes: 100 }, async () => {
    const file = new File([new Uint8Array(101)], "huge.zip");
    file.arrayBuffer = () => assert.fail("the archive must not be read");
    const { files, skipped } = await unpack([{ file }]);
    assert.equal(files.length, 0);
    assert.match(skipped[0].reason, /size limit/);
  }));

test("unpack reports damaged zips instead of failing", async () => {
  const { files, skipped } = await unpack([{ file: new File([strToU8("not a zip")], "broken.zip") }]);
  assert.equal(files.length, 0);
  assert.match(skipped[0].reason, /Could not open/);
});

test("profile suggestions from documents", () => {
  const now = new Date("2026-11-01");
  const docs = [
    { type: "passport", name: "p.pdf", dateOfBirth: "1990-01-01", holderName: "ALI AHMED KHAN" },
    { type: "marriage_cert", name: "n.pdf" },
    { type: "salary_slips", name: "s.pdf", monthlySalary: 250000, currency: "PKR", issueDate: "2026-09-30" },
    { type: "employment_letter", name: "e.pdf", jobStartDate: "2021-03-15" },
    { type: "bank_statement", name: "b.pdf", balance: 2450000, currency: "PKR", issueDate: "2026-09-30" },
    { type: "tax_return", name: "t.pdf" },
    { type: "prior_visas", name: "v.jpg", visaCountry: "United Kingdom" },
    { type: "prior_visas", name: "v2.jpg", visaCountry: "Thailand" },
    { type: "flight_reservation", name: "f.pdf", departureDate: "2026-12-01", returnDate: "2026-12-12" },
    { type: "hotel_booking", name: "h.pdf", destinationCountry: "Germany" },
  ];
  const s = Object.fromEntries(suggestProfile(docs, { maritalStatus: "single" }, now).map((x) => [x.key, x]));
  assert.equal(s.age.value, 36);
  assert.equal(s.maritalStatus.value, "married");
  assert.equal(s.maritalStatus.current, "single");
  assert.equal(s.employment.value, "salaried");
  assert.equal(s.yearsInJob.value, 5.5);
  assert.equal(s.monthlyIncomePkr.value, 250000);
  assert.equal(s.bankBalancePkr.value, 2450000);
  assert.equal(s.taxFiler.value, true);
  assert.equal(s.strongVisasHeld.value, 1);
  assert.equal(s.tripStart.value, "2026-12-01");
  assert.equal(s.tripEnd.value, "2026-12-12");
  assert.equal(s.destination.value, "schengen");
  // Already-correct answers are not re-suggested.
  assert.ok(!suggestProfile(docs, { taxFiler: true }, now).some((x) => x.key === "taxFiler"));
});

test("destination country names", () => {
  assert.equal(destinationFromCountry("Federal Republic of Germany"), "schengen");
  assert.equal(destinationFromCountry("United Kingdom"), "uk");
  assert.equal(destinationFromCountry("USA"), "us");
  assert.equal(destinationFromCountry("Russia"), null);
  assert.equal(destinationFromCountry("Dubai, UAE"), "uae");
});

test("name mismatch against passport", () => {
  const docs = [
    { type: "passport", name: "p", holderName: "ALI AHMED KHAN" },
    { type: "bank_statement", name: "b", holderName: "Mr. Ali Ahmed Khan" },
    { type: "salary_slips", name: "s", holderName: "Bilal Raza" },
  ];
  assert.deepEqual(
    nameMismatches(docs).map((d) => d.name),
    ["s"],
  );
  const a = assess({ destinationId: "uk", profile: {}, documents: docs, now: new Date("2026-11-01") });
  assert.ok(a.factors.some((f) => f.id === "name_mismatch"));
});

test("one file covering several document types satisfies each", () => {
  const docs = [{ type: "cnic", covers: ["frc", "employment_letter"], name: "bundle.pdf" }];
  const a = assess({ destinationId: "schengen", profile: {}, documents: docs, now: new Date("2026-11-01") });
  const have = (t) => [...a.checklist.required, ...a.checklist.recommended].find((c) => c.type === t)?.have;
  assert.equal(have("cnic"), true);
  assert.equal(have("frc"), true);
});

test("Claude output is normalised and validated", () => {
  const r = normaliseExtraction({
    type: "bank_statement",
    also_contains: ["other", "bank_statement", "bank_letter"],
    confidence: 1.4,
    description: "HBL statement",
    holder_name: "Ali Khan",
    fields: {
      expiry_date: "",
      issue_date: "",
      date_of_birth: "not a date",
      period_start: "2026-04-01",
      period_end: "2026-09-30",
      job_start_date: "",
      departure_date: "",
      return_date: "",
      balance: "2,450,000",
      currency: "pkr",
      monthly_salary: "",
      marital_status: "",
      visa_country: "",
      destination_country: "",
      large_unexplained_deposit: false,
    },
  });
  assert.equal(r.type, "bank_statement");
  assert.deepEqual(r.covers, ["bank_letter"]);
  assert.equal(r.confidence, 1);
  assert.equal(r.fields.balance, 2450000);
  assert.equal(r.fields.currency, "PKR");
  assert.equal(r.fields.monthsCovered, 6);
  assert.equal(r.fields.issueDate, "2026-09-30");
  assert.ok(!("dateOfBirth" in r.fields));
  assert.ok(!("largeUnexplainedDeposit" in r.fields));
});

// Demo mode: the sample PDFs go through the real offline pass (pdf.js text
// layer, then name + text classification and field reading).
test("each sample document is sorted to the right type offline", async () => {
  const { pathToFileURL } = await import("node:url");
  const { fileURLToPath } = await import("node:url");
  const workerDir = fileURLToPath(new URL("../node_modules/pdfjs-dist/legacy/build/", import.meta.url));
  globalThis.chrome ??= { runtime: { getURL: (p) => pathToFileURL(workerDir + p).href } };
  const { pdfText } = await import("../src/lib/intake/pdf-text.js");
  const { sampleDocuments, SAMPLE_PROFILE } = await import("../src/lib/demo/sample.js");
  const { CONFIDENT } = await import("../src/lib/intake/classify.js");

  const now = new Date("2026-12-06T12:00:00Z");
  const expected = ["passport", "bank_statement", "salary_slips", "employment_letter", "tax_return", "flight_reservation"];
  const docs = [];
  for (const [i, { path, bytes }] of sampleDocuments(now).entries()) {
    const { text } = await pdfText(new Blob([bytes], { type: "application/pdf" }));
    assert.match(text, /SAMPLE - FICTIONAL DOCUMENT/, `${path} is marked SAMPLE`);
    const byText = classifyByText(text);
    assert.equal(byText?.type, expected[i], `${path} by content alone`);
    const guess = combine(classifyByName(path), byText);
    assert.equal(guess.type, expected[i], path);
    assert.ok(guess.confidence >= CONFIDENT, `${path} confident`);
    docs.push({ type: guess.type, name: path, ...extractFields(text, guess.type) });
  }

  const [passport, statement, slip, noc, , flight] = docs;
  assert.equal(passport.holderName, "SAMPLE APPLICANT");
  assert.equal(passport.passportNumber, "SAMPLE");
  assert.equal(passport.dateOfBirth, "1992-03-15");
  assert.equal(passport.expiryDate, "2032-06-30");
  assert.equal(statement.monthsCovered, 6);
  assert.equal(statement.balance, 1620000);
  assert.equal(slip.monthlySalary, 185000);
  assert.equal(noc.jobStartDate, "2022-03-15");
  assert.equal(flight.departureDate, "2027-02-04");
  assert.equal(flight.returnDate, "2027-02-15");

  // The demo profile is filled from the documents, and gaps remain on purpose.
  const profile = { ...SAMPLE_PROFILE };
  for (const s of suggestProfile(docs, profile, now)) profile[s.key] = s.value;
  assert.equal(profile.employment, "salaried");
  assert.equal(profile.tripStart, "2027-02-04");
  const a = assess({ destinationId: "schengen", profile, documents: docs, now });
  assert.ok(a.improvements.length >= 3, "Improve list has real items");
  assert.ok(
    a.checklist.required.some((c) => !c.have),
    "at least one required document is missing",
  );
});
