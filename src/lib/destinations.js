// Destination and document catalog.
//
// `baseApproval` is the starting point for a Pakistani passport holder
// applying for a short-stay visit visa: 1 minus the most recent published
// refusal rate. `baseQuality` says how far to trust it:
//   official  - read from the official statistics release itself
//   reported  - from the official dataset, but checked only via secondary reports
//   proxy     - no Pakistan figure is published; a broader rate stands in
//   agency    - no official data; figures reported by visa agencies only
//   none      - no published data at all
// Refresh these yearly; each entry names its source and period.

export const DOC_TYPES = {
  passport: {
    label: "Passport (bio-data page)",
    hint: "Current passport. Enter the expiry date so validity can be checked.",
    fields: ["expiryDate"],
  },
  old_passports: {
    label: "Previous passports",
    hint: "Old passports showing past visas and entry/exit stamps.",
  },
  photo: { label: "Passport photo", hint: "Recent photo that meets the destination's size and background spec." },
  cnic: { label: "CNIC", hint: "Front and back of your NADRA national ID card." },
  frc: {
    label: "Family Registration Certificate (FRC)",
    hint: "NADRA FRC, commonly requested to prove family composition and ties.",
  },
  marriage_cert: { label: "Marriage certificate (NADRA)", hint: "Computerised marriage certificate, translated if required." },
  bank_statement: {
    label: "Bank statement",
    hint: "Personal account statement, stamped by the bank. Six months is the usual expectation.",
    fields: ["issueDate", "monthsCovered"],
  },
  bank_letter: {
    label: "Bank maintenance / balance certificate",
    hint: "Letter from your bank confirming account holding and balance. Should be recent.",
    fields: ["issueDate"],
  },
  tax_return: {
    label: "Income tax returns (FBR)",
    hint: "Last two years of filed returns and your Active Taxpayer List status.",
  },
  salary_slips: { label: "Salary slips", hint: "Last 3 to 6 months of payslips.", fields: ["issueDate"] },
  employment_letter: {
    label: "Employment letter / NOC",
    hint: "On company letterhead: role, salary, start date, approved leave dates and confirmation you will return.",
    fields: ["issueDate"],
  },
  business_registration: {
    label: "Business registration",
    hint: "SECP incorporation, chamber of commerce membership, or partnership deed, plus business bank statement.",
  },
  student_letter: { label: "Enrollment letter / university NOC", hint: "Confirms enrollment and permission to travel." },
  education_certificate: {
    label: "Education certificate (degree / Intermediate)",
    hint: "Highest qualification: Bachelor's degree or Intermediate (HSSC/FSc) certificate. Agencies report the UAE now asks applicants aged 18+ for one.",
  },
  property_docs: { label: "Property documents", hint: "Ownership papers for land, house or other assets in Pakistan." },
  invitation_letter: {
    label: "Invitation letter",
    hint: "From your host or the business/conference inviting you, with their ID or residence status.",
  },
  sponsor_docs: {
    label: "Sponsor's documents",
    hint: "Sponsor's ID, bank statements, income proof and a signed sponsorship letter.",
  },
  hotel_booking: { label: "Accommodation booking", hint: "Hotel reservations, or host's address if staying with family." },
  flight_reservation: { label: "Return flight reservation", hint: "A reservation (not necessarily a paid ticket) showing return." },
  itinerary: { label: "Day-by-day itinerary", hint: "Plan of cities and dates matching your bookings." },
  travel_insurance: {
    label: "Travel medical insurance",
    hint: "Schengen requires at least €30,000 cover valid for the whole Schengen area and trip duration.",
  },
  cover_letter: {
    label: "Cover letter",
    hint: "Short letter explaining purpose, dates, who pays, and why you will return.",
  },
  prior_visas: { label: "Copies of previous visas", hint: "Especially US, UK, Schengen, Canada, Australia or Japan visas." },
  application_form: {
    label: "Application form / confirmation",
    hint: "Completed form or online confirmation page (e.g. DS-160 confirmation, VAF, IMM forms).",
  },
  polio_cert: {
    label: "Polio vaccination certificate",
    hint: "Checked at departure from Pakistan. Not part of the visa file for most embassies.",
  },
};

// Documents that depend on the applicant's circumstances.
export function conditionalDocs(profile) {
  const docs = [];
  const emp = profile.employment;
  if (emp === "salaried" || emp === "government") docs.push("employment_letter", "salary_slips");
  if (emp === "business_owner" || emp === "self_employed") docs.push("business_registration");
  if (emp === "student") docs.push("student_letter");
  if (profile.maritalStatus === "married") docs.push("marriage_cert");
  if (profile.sponsored) docs.push("sponsor_docs");
  if (["business", "family_visit", "conference"].includes(profile.tripPurpose)) docs.push("invitation_letter");
  if (profile.ownsProperty) docs.push("property_docs");
  if ((profile.strongVisasHeld ?? 0) > 0) docs.push("prior_visas");
  return docs;
}

export const DESTINATIONS = {
  schengen: {
    name: "Schengen area",
    flag: "🇪🇺",
    baseApproval: 0.541,
    baseSource: "European Commission short-stay visa statistics: 45.9% of decisions on applications lodged in Pakistan were refusals",
    baseAsOf: "2025",
    baseFact: "45.9% of Schengen visa applications made in Pakistan were refused in 2025.",
    baseQuality: "reported",
    baseUrl: "https://home-affairs.ec.europa.eu/policies/schengen/visa-policy/short-stay-visas-issued-schengen-countries_en",
    baseNote: "Varies widely by consulate: reported refusal rates in Pakistan range from about 22% (Germany) to about 79% (Denmark).",
    passportValidityMonths: 3,
    passportValidityNote: "valid at least 3 months beyond your planned departure from the Schengen area",
    dailyCostUsd: 120,
    flightUsd: 900,
    required: ["passport", "photo", "application_form", "bank_statement", "travel_insurance", "hotel_booking", "flight_reservation", "cover_letter", "cnic"],
    recommended: ["frc", "tax_return", "itinerary", "old_passports", "bank_letter", "polio_cert"],
  },
  uk: {
    name: "United Kingdom",
    flag: "🇬🇧",
    baseApproval: 0.57,
    baseSource: "UK Home Office immigration statistics: 57% of visitor visa decisions for Pakistani nationals were grants",
    baseAsOf: "year ending June 2026",
    baseFact: "43% of UK visitor visa decisions for Pakistani nationals were refusals in the year to June 2026.",
    baseQuality: "reported",
    baseUrl: "https://www.gov.uk/government/statistics/immigration-system-statistics-year-ending-june-2026",
    passportValidityMonths: 6,
    passportValidityNote: "valid for the whole stay; 6 months of remaining validity is the safe expectation",
    dailyCostUsd: 150,
    flightUsd: 900,
    required: ["passport", "application_form", "bank_statement", "cover_letter", "cnic"],
    recommended: ["frc", "tax_return", "hotel_booking", "itinerary", "old_passports", "bank_letter", "polio_cert"],
  },
  us: {
    name: "United States",
    flag: "🇺🇸",
    baseApproval: 0.543,
    baseSource: "US State Department adjusted refusal rate for B visas: 45.65% for Pakistan",
    baseAsOf: "fiscal year 2024",
    baseFact: "45.65% of US visitor (B) visa applications from Pakistani nationals were refused in fiscal year 2024.",
    baseQuality: "official",
    baseUrl: "https://travel.state.gov/content/dam/visas/Statistics/Non-Immigrant-Statistics/RefusalRates/FY24.pdf",
    baseNote: "Secondary reports put fiscal year 2025 at about 52% refused; not yet confirmed against the official table.",
    passportValidityMonths: 6,
    passportValidityNote: "valid at least 6 months beyond your intended stay (unless an exemption applies)",
    dailyCostUsd: 150,
    flightUsd: 1400,
    required: ["passport", "photo", "application_form"],
    recommended: ["bank_statement", "tax_return", "cnic", "frc", "old_passports", "itinerary", "polio_cert"],
    // The US has no document submission; supporting papers are only shown at the interview.
    conditionalAsRecommended: true,
    note: "US B1/B2 decisions are made mainly at the interview; documents are support, not a submission file.",
  },
  canada: {
    name: "Canada",
    flag: "🇨🇦",
    baseApproval: 0.49,
    baseSource: "IRCC: 51% of all visitor visa (TRV) applications were refused. IRCC does not publish a rate for Pakistan",
    baseAsOf: "2025",
    baseFact: "51% of all Canadian visitor visa applications were refused in 2025. Canada does not publish a figure for Pakistan.",
    baseQuality: "proxy",
    baseUrl: "https://www.canada.ca/en/immigration-refugees-citizenship/corporate/reports-statistics.html",
    baseNote:
      "This is the rate for all nationalities; Pakistani applicants may fare worse. Visitor visas issued to Pakistani nationals fell from about 43,000 (2023) to about 23,000 (2025).",
    passportValidityMonths: 6,
    passportValidityNote: "a visa cannot be issued past passport expiry, so leave a comfortable margin",
    dailyCostUsd: 130,
    flightUsd: 1400,
    required: ["passport", "photo", "application_form", "bank_statement", "cover_letter", "cnic"],
    recommended: ["frc", "tax_return", "itinerary", "hotel_booking", "flight_reservation", "old_passports", "polio_cert"],
  },
  australia: {
    name: "Australia",
    flag: "🇦🇺",
    baseApproval: 0.569,
    baseSource: "Australian Home Affairs visitor visa programme report: Pakistan grant rates of 58.9%, 60.3%, 56.1% and 52.3% across the four quarters",
    baseAsOf: "July 2024 to June 2025",
    baseFact: "43% of Australian visitor visa decisions for Pakistani citizens were refusals from July 2024 to June 2025.",
    baseQuality: "official",
    baseUrl: "https://www.homeaffairs.gov.au/research-and-stats/files/visitor-visa-june-2025.pdf",
    baseNote: "The most recent quarter (April to June 2025) had the lowest grant rate of the year.",
    passportValidityMonths: 6,
    passportValidityNote: "valid for the whole stay; 6 months is the safe expectation",
    dailyCostUsd: 130,
    flightUsd: 1300,
    required: ["passport", "photo", "application_form", "bank_statement", "cover_letter", "cnic"],
    recommended: ["frc", "tax_return", "itinerary", "hotel_booking", "old_passports", "polio_cert"],
  },
  uae: {
    name: "United Arab Emirates",
    flag: "🇦🇪",
    // No official data. Agencies consistently report roughly even odds for a
    // first-time solo applicant, which is the profile with nothing else known,
    // and much better odds for families and repeat visitors (factors below).
    baseApproval: 0.5,
    baseSource: "Visa agency reports from Pakistan",
    baseAsOf: "2026",
    baseFact:
      "The UAE publishes no refusal statistics. Agencies report roughly even odds for first-time solo applicants, and much better odds for families and repeat visitors.",
    baseQuality: "agency",
    baseUrl: "https://u.ae/en/information-and-services/visa-and-emirates-id/Types-of-visas/tourist-visa",
    baseUrlLabel: "Official UAE tourist visa rules",
    baseNote:
      "Agencies report much higher approval for families travelling together and for repeat visitors. Treat these reports as optimistic. Short transit visas are reported as suspended for Pakistani passports, so apply for a 30- or 60-day visit visa. At the airport, carry a printed visa, a confirmed return ticket and proof of accommodation.",
    familyTravelWeight: 1.0,
    repeatVisitWeight: 1.0,
    passportValidityMonths: 6,
    passportValidityNote: "valid at least 6 months from arrival",
    dailyCostUsd: 120,
    flightUsd: 300,
    required: ["passport", "photo", "cnic", "hotel_booking", "flight_reservation", "bank_statement"],
    recommended: ["education_certificate", "polio_cert"],
  },
};

// Countries whose visas strongly signal a trustworthy travel record.
export const STRONG_VISA_COUNTRIES = ["US", "UK", "Schengen", "Canada", "Australia", "Japan", "New Zealand"];

export function checklistFor(destinationId, profile) {
  const dest = DESTINATIONS[destinationId];
  if (!dest) return { required: [], recommended: [] };
  const required = new Set(dest.required);
  const recommended = new Set(dest.recommended);
  for (const d of conditionalDocs(profile)) (dest.conditionalAsRecommended ? recommended : required).add(d);
  return { required: [...required], recommended: [...recommended].filter((d) => !required.has(d)) };
}
