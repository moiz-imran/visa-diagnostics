// Local, offline document classification from file names and PDF text.
// It is the free first pass; anything it can't place with confidence goes
// to Claude (if the user has a key) or to a one-tap "what is this?" prompt.

// Order matters: earlier rules win ties, so specific phrases come before
// generic ones ("bank statement" before "statement", "old passport" before "passport").
const NAME_RULES = [
  ["old_passports", [/old[\s_-]*passport/, /previous[\s_-]*passport/, /expired[\s_-]*passport/]],
  [
    "prior_visas",
    [
      /\b(us|usa|uk|schengen|canada|canadian|australia|japan|japanese|nz)[\s_-]*visa\b/,
      /previous[\s_-]*visa/,
      /old[\s_-]*visa/,
      /visa[\s_-]*(copy|sticker|stamp)/,
    ],
  ],
  ["application_form", [/ds[\s_-]*160/, /\bvaf\b/, /application[\s_-]*form/, /visa[\s_-]*form/, /\bimm[\s_-]*\d{4}/, /confirmation[\s_-]*page/, /videx/]],
  ["photo", [/passport[\s_-]*(size|photo|pic)/, /^(my[\s_-]*)?(photo|pic|picture|headshot)\b/]],
  ["passport", [/passport/, /\bppt\b/, /bio[\s_-]*(data|page)/]],
  ["photo", [/\bphoto\b/, /\bpic(ture)?\b/, /headshot/]],
  ["frc", [/\bfrc\b/, /family[\s_-]*reg/, /family[\s_-]*tree/]],
  ["cnic", [/\bcnic\b/, /\bnic\b/, /\bnicop\b/, /id[\s_-]*card/, /national[\s_-]*id/, /\bb[\s_-]*form\b/]],
  ["marriage_cert", [/nikah/, /marriage/, /\bmrc\b/]],
  ["bank_letter", [/maintenance[\s_-]*(letter|cert)/, /balance[\s_-]*cert/, /bank[\s_-]*(letter|cert)/, /account[\s_-]*maintenance/]],
  [
    "bank_statement",
    [
      /bank[\s_-]*st(ate)?m(en)?t/,
      /account[\s_-]*statement/,
      /\bstmt\b/,
      /\bestatement/,
      /statement[\s_-]*of[\s_-]*account/,
      /\b(hbl|ubl|mcb|meezan|alfalah|askari|allied|abl|faysal|scb|standard[\s_-]*chartered|bahl|habib)\b.*statement/,
    ],
  ],
  ["salary_slips", [/salary[\s_-]*slip/, /pay[\s_-]*slip/, /payslip/, /salary[\s_-]*certificate/, /pay[\s_-]*stub/]],
  [
    "employment_letter",
    [
      /\bnoc\b/,
      /no[\s_-]*objection/,
      /employment[\s_-]*(letter|cert)/,
      /experience[\s_-]*letter/,
      /leave[\s_-]*(letter|approval)/,
      /appointment[\s_-]*letter/,
      /job[\s_-]*letter/,
      /employer[\s_-]*letter/,
    ],
  ],
  ["tax_return", [/\bitr\b/, /tax[\s_-]*return/, /wealth[\s_-]*statement/, /\bfbr\b/, /\bntn\b/, /\batl\b/, /income[\s_-]*tax/]],
  ["business_registration", [/\bsecp\b/, /incorporation/, /chamber[\s_-]*of[\s_-]*commerce/, /business[\s_-]*reg/, /partnership[\s_-]*deed/, /\bcoi\b/]],
  ["student_letter", [/enrol(l)?ment/, /student[\s_-]*(letter|card|id)/, /university[\s_-]*(letter|noc)/]],
  [
    "education_certificate",
    [
      /degree/,
      /\bintermediate\b/,
      /\b(hssc|ssc|fsc|fa|matric|o[\s_-]*level|a[\s_-]*level)\b/,
      /transcript/,
      /\b(ba|bsc|bs|bcom|bba|mba|ma|msc|mbbs)[\s_-]*(degree|certificate|result)/,
      /diploma/,
      /graduation/,
    ],
  ],
  ["property_docs", [/property/, /\bfard\b/, /registry/, /title[\s_-]*deed/, /allotment/, /sale[\s_-]*deed/, /house[\s_-]*papers/]],
  ["invitation_letter", [/invitation/, /\binvite\b/, /invitation[\s_-]*letter/]],
  ["sponsor_docs", [/sponsor/, /affidavit[\s_-]*of[\s_-]*support/]],
  ["hotel_booking", [/hotel/, /booking[\s_-]*(confirmation|com)/, /airbnb/, /accommodation/, /\blodging\b/]],
  [
    "flight_reservation",
    [/flight/, /\bticket\b/, /e[\s_-]*ticket/, /\bpnr\b/, /air[\s_-]*reservation/, /itinerary[\s_-]*receipt/, /\b(pia|emirates|qatar|etihad|turkish|saudia)\b/],
  ],
  ["itinerary", [/itinerary/, /travel[\s_-]*plan/, /day[\s_-]*by[\s_-]*day/]],
  ["travel_insurance", [/insurance/, /\btakaful\b/, /policy[\s_-]*schedule/]],
  ["cover_letter", [/cover[\s_-]*letter/, /covering[\s_-]*letter/, /purpose[\s_-]*of[\s_-]*(visit|travel)/]],
  ["polio_cert", [/polio/, /vaccination/, /vaccine/, /\bnims\b/]],
];

// Phrases that appear inside the documents themselves (text-layer PDFs).
// Weights reflect how specific a phrase is to that document type.
const TEXT_RULES = [
  [
    "passport",
    [
      [/islamic republic of pakistan/, 1],
      [/\bp<pak/, 3],
      [/passport no/, 2],
      [/date of expiry/, 1],
    ],
  ],
  [
    "bank_statement",
    [
      [/statement of account/, 3],
      [/account statement/, 3],
      [/opening balance/, 2],
      [/closing balance/, 2],
      [/\biban\b/, 1],
      [/transaction date/, 1],
      [/value date/, 1],
      [/\bwithdrawal(s)?\b/, 1],
      [/\bdeposit(s)?\b/, 1],
    ],
  ],
  [
    "bank_letter",
    [
      [/maintenance certificate/, 3],
      [/balance certificate/, 3],
      [/to whom it may concern/, 1],
      [/is maintaining (an|a) account/, 3],
      [/maintaining.*account with us/, 3],
    ],
  ],
  [
    "salary_slips",
    [
      [/pay ?slip/, 3],
      [/salary slip/, 3],
      [/gross (pay|salary)/, 2],
      [/net (pay|salary)/, 2],
      [/basic (pay|salary)/, 1],
      [/deductions/, 1],
    ],
  ],
  [
    "employment_letter",
    [
      [/no objection/, 3],
      [/to whom it may concern/, 1],
      [/is (employed|working) (with|at)/, 3],
      [/has been granted leave/, 3],
      [/date of joining/, 2],
      [/designation/, 1],
    ],
  ],
  [
    "tax_return",
    [
      [/federal board of revenue/, 2],
      [/return of income/, 3],
      [/wealth statement/, 3],
      [/taxable income/, 2],
      [/tax year/, 1],
      [/\biris\b/, 1],
    ],
  ],
  [
    "frc",
    [
      [/family registration certificate/, 4],
      [/national database (and|&) registration authority/, 1],
    ],
  ],
  [
    "cnic",
    [
      [/national identity card/, 3],
      [/identity number/, 1],
    ],
  ],
  [
    "marriage_cert",
    [
      [/marriage registration certificate/, 4],
      [/nikah ?nama/, 3],
      [/date of marriage/, 2],
    ],
  ],
  [
    "travel_insurance",
    [
      [/travel insurance/, 3],
      [/policy (number|no)/, 1],
      [/sum (insured|assured)/, 2],
      [/medical expenses/, 1],
      [/schengen/, 1],
      [/takaful/, 2],
    ],
  ],
  [
    "hotel_booking",
    [
      [/booking confirmation/, 2],
      [/check-?in/, 2],
      [/check-?out/, 2],
      [/\bnights?\b/, 1],
      [/reservation (number|no)/, 1],
    ],
  ],
  [
    "flight_reservation",
    [
      [/e-?ticket/, 3],
      [/booking reference/, 2],
      [/\bpnr\b/, 2],
      [/flight (no|number)/, 2],
      [/departure/, 1],
      [/baggage/, 1],
    ],
  ],
  [
    "invitation_letter",
    [
      [/invitation letter/, 3],
      [/i (hereby )?invite/, 3],
      [/would like to invite/, 3],
      [/letter of invitation/, 3],
    ],
  ],
  [
    "sponsor_docs",
    [
      [/sponsorship/, 3],
      [/i will (bear|cover) (all )?(the )?expenses/, 3],
      [/affidavit of support/, 3],
    ],
  ],
  [
    "business_registration",
    [
      [/securities and exchange commission of pakistan/, 3],
      [/certificate of incorporation/, 3],
      [/chamber of commerce/, 2],
    ],
  ],
  [
    "student_letter",
    [
      [/currently enrolled/, 3],
      [/bona ?fide student/, 3],
      [/registrar/, 1],
    ],
  ],
  [
    "education_certificate",
    [
      [/bachelor of/, 3],
      [/degree of/, 2],
      [/has been awarded/, 2],
      [/board of intermediate/, 3],
      [/higher secondary school certificate/, 4],
      [/secondary school certificate/, 2],
      [/transcript/, 2],
      [/cumulative gpa|cgpa/, 2],
    ],
  ],
  [
    "property_docs",
    [
      [/sale deed/, 3],
      [/\bfard\b/, 3],
      [/registry/, 1],
      [/allotment letter/, 3],
    ],
  ],
  [
    "application_form",
    [
      [/ds-?160/, 3],
      [/confirmation page/, 1],
      [/application for (a )?schengen visa/, 4],
      [/visa application form/, 3],
    ],
  ],
  [
    "cover_letter",
    [
      [/visa officer/, 2],
      [/purpose of (my )?(visit|travel|trip)/, 2],
      [/i intend to/, 1],
      [/the (visa|consular) section/, 2],
    ],
  ],
  [
    "polio_cert",
    [
      [/polio/, 3],
      [/international certificate of vaccination/, 3],
    ],
  ],
];

function normalise(name) {
  return name
    .toLowerCase()
    .replace(/\.[a-z0-9]{2,5}$/, "") // extension
    .replace(/[_.]+/g, " ");
}

// path: "Visa docs/Bank/HBL statement Apr-Sep.pdf" — folder names count too,
// since people often sort into folders like "Bank" or "Passport".
export function classifyByName(path) {
  const parts = path.split("/").filter(Boolean);
  const file = normalise(parts.pop() ?? "");
  for (const [type, patterns] of NAME_RULES) {
    if (patterns.some((re) => re.test(file))) return { type, confidence: 0.75, source: "filename" };
  }
  for (const folder of parts.reverse()) {
    const f = normalise(folder);
    for (const [type, patterns] of NAME_RULES) {
      if (patterns.some((re) => re.test(f))) return { type, confidence: 0.6, source: "folder" };
    }
  }
  return null;
}

export function classifyByText(text) {
  if (!text || text.length < 40) return null;
  const t = text.toLowerCase().replace(/\s+/g, " ");
  const scores = TEXT_RULES.map(([type, rules]) => [type, rules.reduce((s, [re, w]) => s + (re.test(t) ? w : 0), 0)]).sort((a, b) => b[1] - a[1]);
  const [[type, best], [, second = 0] = []] = scores;
  if (best < 3) return null;
  // A clear winner is worth more than a crowded field.
  const confidence = Math.min(0.9, 0.55 + 0.05 * best + (best - second >= 3 ? 0.1 : 0));
  return { type, confidence, source: "content" };
}

// Combine both signals. Text beats a generic name; agreement boosts confidence.
export function combine(byName, byText) {
  if (byName && byText) {
    if (byName.type === byText.type) return { ...byText, confidence: Math.min(0.95, byText.confidence + 0.1), source: "content" };
    return byText.confidence >= byName.confidence ? byText : byName;
  }
  return byText ?? byName ?? null;
}

export const CONFIDENT = 0.6;
