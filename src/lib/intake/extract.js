// Pull the handful of facts the estimate needs out of a document's text layer.
// Every field is optional; anything not found is simply left out.

const MONTHS = { jan: 0, feb: 1, mar: 2, apr: 3, may: 4, jun: 5, jul: 6, aug: 7, sep: 8, sept: 8, oct: 9, nov: 10, dec: 11 };
const MONTH_RE = "(jan|feb|mar|apr|may|jun|jul|aug|sept?|oct|nov|dec)[a-z]*\\.?";

const iso = (y, m, d) => {
  const date = new Date(Date.UTC(y, m, d));
  if (date.getUTCFullYear() !== y || date.getUTCMonth() !== m || date.getUTCDate() !== d) return null;
  return date.toISOString().slice(0, 10);
};
const fullYear = (y) => (y < 100 ? (y > 50 ? 1900 + y : 2000 + y) : y);

// Pakistani documents use day-first dates, so dd/mm/yyyy is assumed.
const DATE_PATTERNS = [
  [new RegExp(`\\b(\\d{4})-(\\d{1,2})-(\\d{1,2})\\b`), (m) => iso(+m[1], +m[2] - 1, +m[3])],
  [new RegExp(`\\b(\\d{1,2})[/.-](\\d{1,2})[/.-](\\d{2,4})\\b`), (m) => iso(fullYear(+m[3]), +m[2] - 1, +m[1])],
  [new RegExp(`\\b(\\d{1,2})[\\s-]+${MONTH_RE}[\\s,-]+(\\d{2,4})\\b`, "i"), (m) => iso(fullYear(+m[3]), MONTHS[m[2].toLowerCase().slice(0, 3)], +m[1])],
  [new RegExp(`\\b${MONTH_RE}\\s+(\\d{1,2}),?\\s+(\\d{4})\\b`, "i"), (m) => iso(+m[3], MONTHS[m[1].toLowerCase().slice(0, 3)], +m[2])],
];

export function parseDate(s) {
  for (const [re, fn] of DATE_PATTERNS) {
    const m = s.match(re);
    if (m) {
      const d = fn(m);
      if (d) return d;
    }
  }
  return null;
}

function allDates(text) {
  const out = [];
  const combined = new RegExp(DATE_PATTERNS.map(([re]) => re.source).join("|"), "gi");
  for (const m of text.matchAll(combined)) {
    const d = parseDate(m[0]);
    if (d) out.push(d);
  }
  return out;
}

function dateAfter(text, labelRe) {
  const m = text.match(new RegExp(`(?:${labelRe.source})[^\\n\\d]{0,25}([^\\n]{6,25})`, "i"));
  return m ? parseDate(m[m.length - 1]) : null;
}

function amountAfter(text, labelRe) {
  const m = text.match(new RegExp(`(?:${labelRe.source})[^\\n\\d]{0,30}?(pkr|rs\\.?|usd|\\$|eur|€|gbp|£)?\\s*([\\d,]+(?:\\.\\d{1,2})?)\\s*(cr|dr)?`, "i"));
  if (!m) return null;
  const amount = Number(m[m.length - 2].replace(/,/g, ""));
  if (!Number.isFinite(amount) || amount <= 0) return null;
  const symbol = (m[m.length - 3] ?? "").toLowerCase();
  const currency = /usd|\$/.test(symbol) ? "USD" : /eur|€/.test(symbol) ? "EUR" : /gbp|£/.test(symbol) ? "GBP" : "PKR";
  return { amount, currency };
}

function monthsBetween(a, b) {
  const [ya, ma, da] = a.split("-").map(Number);
  const [yb, mb, db] = b.split("-").map(Number);
  // Inclusive of both ends: 1 Apr to 30 Sep is 6 months.
  return Math.max(0, Math.round((yb - ya) * 12 + (mb - ma) + (db - da + 1) / 30));
}

// ICAO 9303 TD3 (passport) line 2: number, check, nationality, DOB, check, sex, expiry.
function parseMrz(text) {
  const flat = text.toUpperCase().replace(/[\s«]/g, "");
  const m = flat.match(/([A-Z0-9<]{9})[0-9<]([A-Z<]{3})(\d{6})[0-9<]([MFX<])(\d{6})/);
  if (!m) return null;
  const date = (s, future) => {
    const yy = +s.slice(0, 2);
    // Expiry dates are in the future relative to issue; birth dates in the past.
    const y = future ? 2000 + yy : yy > new Date().getFullYear() % 100 ? 1900 + yy : 2000 + yy;
    return iso(y, +s.slice(2, 4) - 1, +s.slice(4, 6));
  };
  const names = flat.match(/P[<A-Z]([A-Z<]{3})([A-Z]+)<<([A-Z<]+?)<{2,}/);
  return {
    passportNumber: m[1].replace(/</g, ""),
    nationality: m[2].replace(/</g, ""),
    dateOfBirth: date(m[3], false),
    expiryDate: date(m[5], true),
    holderName: names ? `${names[3].replace(/</g, " ").trim()} ${names[2]}`.trim() : undefined,
  };
}

export function extractFields(text, type) {
  if (!text) return {};
  const t = text.replace(/[ \t]+/g, " ");
  const f = {};

  switch (type) {
    case "passport": {
      const mrz = parseMrz(t);
      if (mrz) Object.assign(f, mrz);
      f.expiryDate ??= dateAfter(t, /date of expiry|expiry date|expires/);
      f.dateOfBirth ??= dateAfter(t, /date of birth|d\.?o\.?b/);
      break;
    }
    case "bank_statement": {
      const range = t.match(new RegExp(`(?:from|period)[:\\s]*([^\\n]{6,22}?)\\s*(?:to|-|–|till|through)\\s*([^\\n]{6,22})`, "i"));
      const start = range && parseDate(range[1]);
      const end = range && parseDate(range[2]);
      if (start && end && end > start) {
        f.periodStart = start;
        f.periodEnd = end;
        f.monthsCovered = monthsBetween(start, end);
        f.issueDate = end;
      } else {
        const dates = allDates(t).sort();
        if (dates.length >= 2) {
          f.periodStart = dates[0];
          f.periodEnd = dates[dates.length - 1];
          f.monthsCovered = monthsBetween(f.periodStart, f.periodEnd);
          f.issueDate = f.periodEnd;
        }
      }
      const bal = amountAfter(t, /closing balance|available balance|ending balance|balance as (on|of)[^\n]{0,15}/);
      if (bal) {
        f.balance = bal.amount;
        f.currency = bal.currency;
      }
      break;
    }
    case "bank_letter": {
      f.issueDate = dateAfter(t, /dated?|date of issue/) ?? allDates(t).sort().at(-1);
      const bal = amountAfter(t, /balance|amount of/);
      if (bal) {
        f.balance = bal.amount;
        f.currency = bal.currency;
      }
      break;
    }
    case "salary_slips": {
      const pay = amountAfter(t, /net (pay|salary)|take home/) ?? amountAfter(t, /gross (pay|salary)/);
      if (pay) {
        f.monthlySalary = pay.amount;
        f.currency = pay.currency;
      }
      f.issueDate = allDates(t).sort().at(-1);
      break;
    }
    case "employment_letter": {
      f.jobStartDate = dateAfter(t, /date of joining|joined (us|the company)? ?on|employed (with us )?since|working with us since/);
      f.issueDate = dateAfter(t, /dated?/) ?? allDates(t).sort().at(-1);
      const pay = amountAfter(t, /salary|remuneration/);
      if (pay) {
        f.monthlySalary = pay.amount;
        f.currency = pay.currency;
      }
      break;
    }
    case "flight_reservation": {
      const dates = allDates(t).sort();
      if (dates.length) {
        f.departureDate = dates[0];
        if (dates.length > 1) f.returnDate = dates[dates.length - 1];
      }
      break;
    }
    case "travel_insurance":
    case "hotel_booking": {
      const dates = allDates(t).sort();
      if (dates.length > 1) {
        f.startDate = dates[0];
        f.endDate = dates[dates.length - 1];
      }
      break;
    }
  }
  for (const k of Object.keys(f)) if (f[k] === null || f[k] === undefined) delete f[k];
  return f;
}
