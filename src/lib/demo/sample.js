// Demo mode: a fictional applicant and synthetic text-layer PDFs.
// The dashboard generates the PDFs when the sample is loaded, dated from that
// day, and feeds them through the real intake pipeline (offline only).
// Every name and number here is invented. The passport number is "SAMPLE",
// which no real passport format can match, and no account number or IBAN is used.

export const SAMPLE_FILES = [
  "Sample applicant/SAMPLE passport bio page.pdf",
  "Sample applicant/SAMPLE bank statement.pdf",
  "Sample applicant/SAMPLE salary slip.pdf",
  "Sample applicant/SAMPLE employer NOC.pdf",
  "Sample applicant/SAMPLE tax return.pdf",
  "Sample applicant/SAMPLE flight booking.pdf",
];

// Answers the documents can't give. The rest (age, job, income, balance,
// tax filer, trip dates) comes from the documents via the suggestion step.
export const SAMPLE_PROFILE = {
  destination: "schengen",
  tripPurpose: "tourism",
  maritalStatus: "single",
  strongVisasHeld: 0,
  otherCountriesVisited: 2,
  refusalsThisDestination: 0,
  refusalsOther: 0,
};

const NAME = "Sample Applicant";
const BANNER = "SAMPLE - FICTIONAL DOCUMENT FOR DEMONSTRATION ONLY. NOT A REAL PERSON. NOT VALID.";

const DAY = 24 * 60 * 60 * 1000;
const addDays = (d, n) => new Date(d.getTime() + n * DAY);
const dmy = (d) => `${String(d.getUTCDate()).padStart(2, "0")}/${String(d.getUTCMonth() + 1).padStart(2, "0")}/${d.getUTCFullYear()}`;
const yymmdd = (d) =>
  `${String(d.getUTCFullYear() % 100).padStart(2, "0")}${String(d.getUTCMonth() + 1).padStart(2, "0")}${String(d.getUTCDate()).padStart(2, "0")}`;
const monthsBefore = (d, n) => new Date(Date.UTC(d.getUTCFullYear(), d.getUTCMonth() - n, d.getUTCDate()));

// Dates are relative to `now` so the demo stays current whenever it is loaded.
// The gaps on purpose: no CNIC, photo, application form, insurance, hotel or
// cover letter, so "Improve" has real items.
export function sampleDocuments(now = new Date()) {
  const dob = new Date(Date.UTC(now.getUTCFullYear() - 34, 2, 15));
  const expiry = new Date(Date.UTC(now.getUTCFullYear() + 6, 5, 30));
  const stmtEnd = addDays(now, -5);
  const stmtStart = addDays(monthsBefore(stmtEnd, 6), 1); // six full months
  const joined = new Date(Date.UTC(now.getUTCFullYear() - 4, 2, 15));
  const depart = addDays(now, 60);
  const back = addDays(depart, 11);
  const taxYear = now.getUTCFullYear() - 1;

  const docs = [
    [
      "PASSPORT",
      "Islamic Republic of Pakistan",
      "Type: P   Country code: PAK   Passport No: SAMPLE",
      `Surname: APPLICANT   Given names: SAMPLE`,
      `Date of birth: ${dmy(dob)}   Sex: F`,
      `Date of expiry: ${dmy(expiry)}.`,
      "P<PAKAPPLICANT<<SAMPLE<<<<<<<<<<<<<<<<<<<<<<<<",
      `SAMPLE<<<0PAK${yymmdd(dob)}0F${yymmdd(expiry)}0<<<<<<<<<<<<<<00`,
    ],
    [
      "Example Bank Limited (fictional)",
      "Statement of Account",
      `Account title: ${NAME}   Account no: SAMPLE-0000`,
      `Period: ${dmy(stmtStart)} to ${dmy(stmtEnd)}`,
      "Opening Balance: PKR 1,150,000.00",
      "Transaction date   Description   Withdrawal   Deposit",
      "Salary credit   Deposit 185,000",
      "Utility bill   Withdrawal 12,400",
      "Closing Balance: PKR 1,620,000.00",
    ],
    [
      "Example Software Pvt Ltd (fictional)",
      `Pay Slip for ${NAME}`,
      "Basic Salary 140,000",
      "Gross Salary 210,000",
      "Deductions 25,000",
      "Net Pay Rs. 185,000",
      `Paid on ${dmy(addDays(now, -6))}`,
    ],
    [
      "Example Software Pvt Ltd (fictional)",
      `Dated ${dmy(addDays(now, -3))}`,
      "To whom it may concern",
      `This is to certify that ${NAME} is employed with Example Software Pvt Ltd.`,
      "Designation: Senior Analyst",
      `Date of joining: ${dmy(joined)}`,
      `${NAME} has been granted leave for the trip dates.`,
      "We have no objection to this travel.",
    ],
    [
      "Federal Board of Revenue (sample layout)",
      `Return of Income for Tax Year ${taxYear}`,
      `Taxpayer: ${NAME}   NTN: SAMPLE`,
      "Taxable income: PKR 2,220,000",
      "Tax paid: PKR 151,000",
    ],
    [
      "Example Air (fictional)",
      "E-Ticket and itinerary receipt",
      `Passenger: ${NAME}   Booking reference: SAMPLE`,
      `Flight No EX 101   Departure ${dmy(depart)}   Lahore to Frankfurt`,
      `Flight No EX 102   Departure ${dmy(back)}   Frankfurt to Lahore`,
      "Baggage: 30 kg",
    ],
  ];
  return SAMPLE_FILES.map((path, i) => ({ path, bytes: makePdf([BANNER, "", ...docs[i], "", BANNER]) }));
}

// The sample as intake inputs: generated in memory, so nothing is fetched.
export function sampleInputs(now = new Date()) {
  return sampleDocuments(now).map(({ path, bytes }) => ({ file: new File([bytes], path.split("/").pop(), { type: "application/pdf" }), path }));
}

// One-page PDF with a text layer, so pdf.js can read it like a real export.
export function makePdf(lines) {
  const esc = (s) => s.replace(/[\\()]/g, "\\$&");
  const body = lines.map((l, i) => `${i ? "0 -18 Td " : ""}(${esc(l)}) Tj`).join("\n");
  // Big red watermark first, so it reads SAMPLE before anything else.
  const content = `BT 1 0 0 rg /F1 110 Tf 0.7 0.7 -0.7 0.7 130 420 Tm (SAMPLE) Tj ET\nBT 0 0 0 rg /F1 10 Tf 40 790 Td\n${body}\nET`;
  const objects = [
    "<< /Type /Catalog /Pages 2 0 R >>",
    "<< /Type /Pages /Kids [3 0 R] /Count 1 >>",
    "<< /Type /Page /Parent 2 0 R /MediaBox [0 0 595 842] /Contents 4 0 R /Resources << /Font << /F1 5 0 R >> >> >>",
    `<< /Length ${content.length} >>\nstream\n${content}\nendstream`,
    "<< /Type /Font /Subtype /Type1 /BaseFont /Helvetica /Encoding /WinAnsiEncoding >>",
  ];
  let out = "%PDF-1.4\n";
  const offsets = objects.map((o, i) => {
    const at = out.length;
    out += `${i + 1} 0 obj\n${o}\nendobj\n`;
    return at;
  });
  const xref = out.length;
  out += `xref\n0 ${objects.length + 1}\n0000000000 65535 f \n${offsets.map((o) => `${String(o).padStart(10, "0")} 00000 n \n`).join("")}`;
  out += `trailer\n<< /Size ${objects.length + 1} /Root 1 0 R >>\nstartxref\n${xref}\n%%EOF\n`;
  return new TextEncoder().encode(out); // ASCII only, so byte offsets equal string offsets
}
