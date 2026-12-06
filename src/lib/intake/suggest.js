// Turn facts read from documents into suggested profile answers, so the user
// confirms instead of typing. Nothing is applied without their click.

import { DOC_TYPES } from "../destinations.js";

const SCHENGEN = [
  "austria",
  "belgium",
  "czech",
  "czechia",
  "denmark",
  "estonia",
  "finland",
  "france",
  "germany",
  "greece",
  "hungary",
  "iceland",
  "italy",
  "latvia",
  "liechtenstein",
  "lithuania",
  "luxembourg",
  "malta",
  "netherlands",
  "norway",
  "poland",
  "portugal",
  "slovakia",
  "slovenia",
  "spain",
  "sweden",
  "switzerland",
  "croatia",
  "schengen",
];

export function destinationFromCountry(country) {
  const c = (country ?? "").toLowerCase();
  if (!c) return null;
  if (SCHENGEN.some((s) => c.includes(s))) return "schengen";
  if (/\b(uk|united kingdom|britain|england|scotland)\b/.test(c)) return "uk";
  if (/\b(us|usa|united states|america)\b/.test(c)) return "us";
  if (c.includes("canada")) return "canada";
  if (c.includes("australia")) return "australia";
  if (/\b(uae|emirates|dubai|abu dhabi)\b/.test(c)) return "uae";
  return null;
}

function yearsSince(dateStr, now) {
  const d = new Date(dateStr);
  if (Number.isNaN(d.getTime())) return null;
  return (now - d) / (365.25 * 24 * 3600 * 1000);
}

const latest = (docs, key) => docs.filter((d) => d[key] !== undefined).sort((a, b) => (b.issueDate ?? "").localeCompare(a.issueDate ?? ""))[0];
const typesOf = (d) => [d.type, ...(d.covers ?? [])];
const ofType = (docs, ...types) => docs.filter((d) => typesOf(d).some((t) => types.includes(t)));

function toPkr(amount, currency, rate) {
  if (!currency || currency === "PKR") return amount;
  if (currency === "USD") return Math.round(amount * rate);
  return null; // other currencies: don't guess a rate
}

/**
 * @returns {{key: string, value: any, display: string, reason: string, current: any}[]}
 */
export function suggestProfile(docs, profile = {}, now = new Date()) {
  const s = [];
  const rate = Number(profile.pkrPerUsd) || 280;
  const add = (key, value, display, reason) => {
    if (value === undefined || value === null || value === "") return;
    if (profile[key] === value) return;
    s.push({ key, value, display, reason, current: profile[key] });
  };
  const label = (d) => DOC_TYPES[d.type]?.label ?? d.name;

  const dobDoc = ofType(docs, "passport", "cnic").find((d) => d.dateOfBirth) ?? docs.find((d) => d.dateOfBirth);
  if (dobDoc) {
    const age = Math.floor(yearsSince(dobDoc.dateOfBirth, now));
    if (age > 0 && age < 110) add("age", age, String(age), `Date of birth on your ${label(dobDoc)}`);
  }

  const married = ofType(docs, "marriage_cert")[0] ?? docs.find((d) => d.maritalStatus === "married");
  if (married) add("maritalStatus", "married", "Married", `Found your ${label(married)}`);

  if (!profile.employment) {
    const emp = ofType(docs, "salary_slips", "employment_letter")[0];
    const biz = ofType(docs, "business_registration")[0];
    const student = ofType(docs, "student_letter")[0];
    if (emp) add("employment", "salaried", "Salaried", `Found your ${label(emp)}`);
    else if (biz) add("employment", "business_owner", "Business owner", `Found your ${label(biz)}`);
    else if (student) add("employment", "student", "Student", `Found your ${label(student)}`);
  }

  const jobDoc = docs.find((d) => d.jobStartDate);
  if (jobDoc) {
    const years = yearsSince(jobDoc.jobStartDate, now);
    if (years !== null && years >= 0)
      add("yearsInJob", Math.round(years * 2) / 2, `${Math.round(years * 2) / 2} years`, `Joining date on your ${label(jobDoc)}`);
  }

  const salaryDoc = latest(ofType(docs, "salary_slips", "employment_letter"), "monthlySalary");
  if (salaryDoc) {
    const pkr = toPkr(salaryDoc.monthlySalary, salaryDoc.currency, rate);
    if (pkr) add("monthlyIncomePkr", pkr, `PKR ${pkr.toLocaleString()}`, `From your ${label(salaryDoc)}`);
  }

  const balDoc = latest(ofType(docs, "bank_statement", "bank_letter"), "balance");
  if (balDoc) {
    const pkr = toPkr(balDoc.balance, balDoc.currency, rate);
    if (pkr) add("bankBalancePkr", pkr, `PKR ${pkr.toLocaleString()}`, `Balance on your ${label(balDoc)}`);
  }
  const deposit = ofType(docs, "bank_statement").find((d) => d.largeUnexplainedDeposit);
  if (deposit) add("largeRecentDeposit", true, "Yes", `A large one-off credit appears on your ${label(deposit)}`);

  const tax = ofType(docs, "tax_return")[0];
  if (tax) add("taxFiler", true, "Yes", `Found your ${label(tax)}`);

  const property = ofType(docs, "property_docs")[0];
  if (property) add("ownsProperty", true, "Yes", `Found your ${label(property)}`);

  const sponsor = ofType(docs, "sponsor_docs")[0];
  if (sponsor) add("sponsored", true, "Yes", `Found ${label(sponsor)}`);

  const visas = ofType(docs, "prior_visas");
  if (visas.length) {
    const isStrong = (c) => ["schengen", "uk", "us", "canada", "australia"].includes(destinationFromCountry(c)) || /japan|new zealand/.test(c);
    const countries = new Set(visas.map((v) => (v.visaCountry ?? "").toLowerCase()).filter(isStrong));
    const n = countries.size || visas.length;
    if ((Number(profile.strongVisasHeld) || 0) < n) add("strongVisasHeld", n, String(n), `${visas.length} previous visa file(s) uploaded`);
  }

  const flight = ofType(docs, "flight_reservation").find((d) => d.departureDate);
  if (flight) {
    add("tripStart", flight.departureDate, flight.departureDate, `Departure on your ${label(flight)}`);
    if (flight.returnDate && flight.returnDate > flight.departureDate) add("tripEnd", flight.returnDate, flight.returnDate, `Return on your ${label(flight)}`);
  }

  const destDoc = ofType(docs, "hotel_booking", "flight_reservation", "invitation_letter", "travel_insurance").find((d) =>
    destinationFromCountry(d.destinationCountry),
  );
  if (destDoc) {
    const dest = destinationFromCountry(destDoc.destinationCountry);
    add("destination", dest, destDoc.destinationCountry, `From your ${label(destDoc)}`);
  }

  return s;
}

// Names on documents should match the passport. Returns docs that don't.
export function nameMismatches(docs) {
  const tokens = (n) =>
    new Set(
      n
        .toUpperCase()
        .replace(/[^A-Z ]/g, " ")
        .split(/\s+/)
        .filter((t) => t.length > 1 && !["MR", "MRS", "MS", "MUHAMMAD", "MOHAMMAD", "SYED"].includes(t)),
    );
  const passport = docs.find((d) => d.type === "passport" && d.holderName);
  if (!passport) return [];
  const ref = tokens(passport.holderName);
  if (!ref.size) return [];
  const personal = new Set([
    "bank_statement",
    "bank_letter",
    "salary_slips",
    "employment_letter",
    "tax_return",
    "cnic",
    "travel_insurance",
    "flight_reservation",
  ]);
  return docs.filter((d) => {
    if (d === passport || !d.holderName || !personal.has(d.type)) return false;
    const t = tokens(d.holderName);
    const shared = [...t].filter((x) => ref.has(x)).length;
    return t.size > 0 && shared / Math.min(t.size, ref.size) < 0.5;
  });
}
