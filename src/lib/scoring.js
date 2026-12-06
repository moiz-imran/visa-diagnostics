// Transparent, rule-based approval estimate.
//
// Each factor adds or subtracts log-odds from the destination's baseline, so
// every point of the final percentage can be traced to a reason the
// applicant can read. The weights are judgement calls, not a trained model.

import { DESTINATIONS, DOC_TYPES, checklistFor } from "./destinations.js";
import { nameMismatches } from "./intake/suggest.js";

const MIN_P = 0.03;
const MAX_P = 0.95;
const DAY_MS = 24 * 60 * 60 * 1000;

const logit = (p) => Math.log(p / (1 - p));
const sigmoid = (x) => 1 / (1 + Math.exp(-x));
const clamp = (v, lo, hi) => Math.min(hi, Math.max(lo, v));

function parseDate(value) {
  if (!value) return null;
  const d = new Date(value);
  return Number.isNaN(d.getTime()) ? null : d;
}

function addMonths(date, months) {
  const d = new Date(date);
  d.setMonth(d.getMonth() + months);
  return d;
}

function tripDays(profile) {
  const start = parseDate(profile.tripStart);
  const end = parseDate(profile.tripEnd);
  if (!start || !end || end < start) return null;
  return Math.round((end - start) / DAY_MS) + 1;
}

// A factor: { id, label, weight, detail, fixable, category }
function profileFactors(profile, dest) {
  const f = [];
  const add = (id, label, weight, detail, extra = {}) => f.push({ id, label, weight, detail, category: "profile", ...extra });
  const rate = Number(profile.pkrPerUsd) || 280;

  switch (profile.employment) {
    case "government":
      add("employment", "Government employee", 0.5, "Stable public-sector job is a strong tie to Pakistan.");
      break;
    case "salaried":
      add("employment", "Salaried employee", 0.35, "Permanent employment shows a reason to return.");
      break;
    case "business_owner":
      add("employment", "Business owner", 0.25, "Registered business is a tie, if backed by tax and bank records.");
      break;
    case "self_employed":
      add("employment", "Self-employed / freelancer", 0, "Officers look for consistent, documented income.");
      break;
    case "student":
      add("employment", "Student", 0, "Enrollment letter and sponsor documents carry the application.");
      break;
    case "retired":
      add("employment", "Retired", 0.1, "Pension and assets in Pakistan help.");
      break;
    case "homemaker":
      add("employment", "Homemaker", -0.2, "Usually needs a sponsoring spouse with strong documents.");
      break;
    case "unemployed":
      add("employment", "Unemployed", -0.8, "No job is one of the most common refusal reasons (weak ties).", { fixable: false });
      break;
  }

  const years = Number(profile.yearsInJob);
  if (["salaried", "government", "business_owner", "self_employed"].includes(profile.employment) && profile.yearsInJob !== "" && !Number.isNaN(years)) {
    if (years >= 2) add("tenure", "2+ years in current job/business", 0.15, "Long tenure suggests stability.");
    else if (years < 0.5) add("tenure", "Less than 6 months in current job", -0.2, "Recent job changes reduce perceived stability.");
  }

  if (profile.taxFiler === true) add("tax", "Active tax filer (FBR ATL)", 0.3, "Filed returns corroborate declared income.");
  else if (profile.taxFiler === false)
    add("tax", "Not a tax filer", -0.3, "Income without tax records is hard to verify.", {
      fixable: true,
      fix: "Register and file returns with FBR before applying.",
    });

  const income = Number(profile.monthlyIncomePkr);
  if (income > 0 && !profile.sponsored) {
    const usd = income / rate;
    if (usd >= 1500) add("income", "Strong monthly income", 0.3, `About $${Math.round(usd)} per month.`);
    else if (usd >= 700) add("income", "Moderate monthly income", 0.15, `About $${Math.round(usd)} per month.`);
    else if (usd < 300) add("income", "Low monthly income", -0.3, `About $${Math.round(usd)} per month relative to trip cost.`);
  }

  const days = tripDays(profile);
  const balance = Number(profile.bankBalancePkr);
  if (balance > 0 && days) {
    const tripCostUsd = dest.dailyCostUsd * days + dest.flightUsd;
    const ratio = balance / rate / tripCostUsd;
    const detail = `Balance ≈ $${Math.round(balance / rate).toLocaleString()} vs estimated trip cost ≈ $${tripCostUsd.toLocaleString()} (${ratio.toFixed(1)}×).`;
    if (ratio >= 3) add("funds", "Funds comfortably cover the trip", 0.4, detail);
    else if (ratio >= 1.5) add("funds", "Funds cover the trip", 0.2, detail);
    else if (ratio >= 1)
      add("funds", "Funds barely cover the trip", -0.2, detail, {
        fixable: true,
        fix: "Build a higher, steady balance (aim for 3× the trip cost) or add a sponsor.",
      });
    else add("funds", "Funds do not cover the trip", -0.7, detail, { fixable: true, fix: "Increase savings or add a documented sponsor before applying." });
  }

  if (profile.largeRecentDeposit) {
    add("deposit", "Large unexplained recent deposit", -0.5, "Lump sums just before applying look like 'funds parking', a frequent refusal reason.", {
      fixable: true,
      fix: "Document the source (sale deed, gift deed, salary arrears) or wait until the balance has been stable for months.",
    });
  }

  if (profile.maritalStatus === "married") add("married", "Married", 0.15, "Family ties in Pakistan.");
  if (profile.childrenStayingHome) add("children", "Children staying in Pakistan", 0.2, "Strong reason to return.");
  if (profile.ownsProperty) add("property", "Owns property in Pakistan", 0.2, "Assets are a tie to home.");

  const strong = Number(profile.strongVisasHeld) || 0;
  if (strong >= 2)
    add("history", "Multiple prior visas to US/UK/Schengen/etc.", 0.9, "A clean record of using and respecting strong visas is the best predictor.");
  else if (strong === 1) add("history", "Prior visa to US/UK/Schengen/etc.", 0.6, "Previous compliance with a strong visa weighs heavily.");
  const other = Number(profile.otherCountriesVisited) || 0;
  if (other >= 3) add("travel", "Travelled to 3+ other countries", 0.3, "Shows a pattern of returning home.");
  else if (other >= 1) add("travel", "Some international travel", 0.15, "Shows you have travelled and returned.");
  else if (strong === 0)
    add("travel", "No travel history", -0.2, "First-time travellers get closer scrutiny.", {
      fixable: true,
      fix: "Consider a trip to an easier destination first (e.g. Turkey, Malaysia, Thailand, UAE) to build history.",
    });

  const sameRefusals = Number(profile.refusalsThisDestination) || 0;
  const otherRefusals = Number(profile.refusalsOther) || 0;
  if (sameRefusals > 0)
    add(
      "refusal_same",
      `${sameRefusals} previous refusal(s) for ${dest.name}`,
      -Math.min(1, 0.5 * sameRefusals),
      "Re-applying without addressing the stated refusal reasons usually fails again.",
      { fixable: true, fix: "Address every point in the refusal letter explicitly in your cover letter." },
    );
  if (otherRefusals > 0)
    add(
      "refusal_other",
      `${otherRefusals} refusal(s) elsewhere`,
      -Math.min(0.6, 0.25 * otherRefusals),
      "Prior refusals must be declared and will be considered.",
    );
  if (profile.overstayOrDeportation) add("overstay", "Previous overstay or deportation", -2, "This is the most serious negative factor.");

  const age = Number(profile.age);
  if (age && age < 26 && profile.maritalStatus !== "married" && ["student", "unemployed", "self_employed"].includes(profile.employment)) {
    add("age", "Young, single, without settled employment", -0.25, "Officers see this profile as higher migration risk.");
  }

  if (days) {
    if (days > 30 && profile.tripPurpose === "tourism")
      add("duration", "Long tourist trip (30+ days)", -0.3, `${days} days is long for tourism relative to your leave/ties.`, {
        fixable: true,
        fix: "Shorten the trip to match your approved leave.",
      });
    else if (days <= 14) add("duration", "Short, well-defined trip", 0.1, `${days} days.`);
  }

  if (dest.familyTravelWeight && profile.travellingWithFamily) {
    add(
      "family_travel",
      "Travelling together as a family",
      dest.familyTravelWeight,
      `Families applying together are reported to fare much better for ${dest.name}.`,
    );
  }
  if (dest.repeatVisitWeight && profile.visitedDestinationBefore) {
    add(
      "repeat_visit",
      `Visited ${dest.name} before and left on time`,
      dest.repeatVisitWeight,
      "A clean record with this country is one of the strongest signals.",
    );
  }

  if (profile.familyInDestination && profile.tripPurpose === "tourism") {
    add("family_dest", `Close family living in ${dest.name}`, -0.1, "Can raise questions about intent; declare it honestly.");
  }

  return f;
}

function documentFactors(profile, docs, dest, destId, now) {
  const f = [];
  const add = (id, label, weight, detail, extra = {}) => f.push({ id, label, weight, detail, category: "documents", ...extra });
  const { required, recommended } = checklistFor(destId, profile);
  const byType = new Map();
  // A single file can cover several types (e.g. one PDF with CNIC, FRC and NOC).
  for (const d of docs) {
    for (const t of new Set([d.type, ...(d.covers ?? [])])) {
      if (!byType.has(t)) byType.set(t, []);
      byType.get(t).push(d);
    }
  }

  const missingRequired = required.filter((t) => !byType.has(t));
  const missingRecommended = recommended.filter((t) => !byType.has(t));

  // A fixed weight per missing document, so uploading any one of them always
  // helps by the same amount. (Users see bands, so a long list of gaps
  // simply bottoms out at "High risk".)
  const reqWeight = -0.45;
  for (const t of missingRequired) {
    add(`missing_${t}`, `Missing: ${DOC_TYPES[t]?.label ?? t}`, reqWeight, DOC_TYPES[t]?.hint ?? "", {
      fixable: true,
      fix: `Upload your ${DOC_TYPES[t]?.label ?? t}.`,
      docType: t,
    });
  }
  const recWeight = -0.1;
  for (const t of missingRecommended) {
    add(`missing_${t}`, `Recommended: ${DOC_TYPES[t]?.label ?? t}`, recWeight, DOC_TYPES[t]?.hint ?? "", {
      fixable: true,
      fix: `Add your ${DOC_TYPES[t]?.label ?? t}.`,
      docType: t,
      minor: true,
    });
  }

  const passport = (byType.get("passport") ?? [])
    .map((d) => parseDate(d.expiryDate))
    .filter(Boolean)
    .sort((a, b) => b - a)[0];
  if (passport) {
    const tripEnd = parseDate(profile.tripEnd) ?? now;
    const needed = addMonths(tripEnd, dest.passportValidityMonths);
    if (passport < needed) {
      add(
        "passport_validity",
        "Passport validity too short",
        -1.5,
        `Expires ${passport.toISOString().slice(0, 10)}; it should be ${dest.passportValidityNote}.`,
        { fixable: true, fix: "Renew your passport before applying." },
      );
    }
  }

  const mismatched = nameMismatches(docs);
  if (mismatched.length) {
    add(
      "name_mismatch",
      "Name differs from your passport",
      -0.3,
      `${mismatched.map((d) => DOC_TYPES[d.type]?.label ?? d.name).join(", ")}: “${mismatched[0].holderName}” vs passport “${docs.find((d) => d.type === "passport" && d.holderName).holderName}”.`,
      { fixable: true, fix: "Make names consistent across documents, or explain the difference (e.g. spelling, married name) in your cover letter." },
    );
  }

  if (["business", "conference"].includes(profile.tripPurpose) && byType.has("invitation_letter")) {
    add("purpose", "Business/conference trip with invitation", 0.2, "A verifiable inviter makes the purpose credible.");
  }

  for (const d of byType.get("bank_statement") ?? []) {
    const months = Number(d.monthsCovered);
    if (d.monthsCovered && months < 3) {
      add("statement_short", "Bank statement covers under 3 months", -0.3, `Statement covers ${months} month(s); 6 is expected.`, {
        fixable: true,
        fix: "Get a 6-month stamped statement from your bank.",
      });
      break;
    }
  }

  for (const t of ["bank_statement", "bank_letter", "employment_letter"]) {
    for (const d of byType.get(t) ?? []) {
      const issued = parseDate(d.issueDate);
      if (issued && now - issued > 30 * DAY_MS) {
        add(
          `stale_${t}`,
          `${DOC_TYPES[t].label} is over a month old`,
          -0.15,
          `Issued ${issued.toISOString().slice(0, 10)}; most missions expect it to be recent.`,
          { fixable: true, fix: `Get a fresh ${DOC_TYPES[t].label.toLowerCase()}.` },
        );
        break;
      }
    }
  }

  return { factors: f, required, recommended, missingRequired, missingRecommended, byType };
}

function confidenceOf(profile, baseQuality) {
  const keys = [
    "employment",
    "taxFiler",
    "monthlyIncomePkr",
    "bankBalancePkr",
    "maritalStatus",
    "strongVisasHeld",
    "otherCountriesVisited",
    "tripStart",
    "tripEnd",
    "tripPurpose",
    "age",
  ];
  const filled = keys.filter((k) => profile[k] !== undefined && profile[k] !== "" && profile[k] !== null).length;
  const ratio = filled / keys.length;
  // Never "high": this is a heuristic, not a trained model. Weak baseline data caps it further.
  const levels = ["very low", "low", "medium"];
  const fromProfile = ratio >= 0.8 ? 2 : ratio >= 0.5 ? 1 : 0;
  const fromBaseline = { official: 2, reported: 2, proxy: 1, agency: 0, none: 0 }[baseQuality] ?? 2;
  return levels[Math.min(fromProfile, fromBaseline)];
}

export function assess({ destinationId, profile = {}, documents = [], now = new Date() }) {
  const dest = DESTINATIONS[destinationId];
  if (!dest) throw new Error(`Unknown destination: ${destinationId}`);

  const pf = profileFactors(profile, dest);
  const df = documentFactors(profile, documents, dest, destinationId, now);

  const base = logit(dest.baseApproval);
  const total = [...pf, ...df.factors].reduce((s, x) => s + x.weight, 0);
  const probability = clamp(sigmoid(base + total), MIN_P, MAX_P);

  // impact: how many probability points this factor moves the estimate,
  // measured as the difference with the factor removed.
  const factors = [...pf, ...df.factors].map((x) => ({
    ...x,
    impact: probability - clamp(sigmoid(base + total - x.weight), MIN_P, MAX_P),
  }));
  const improvements = factors
    .filter((x) => x.fixable && x.weight < 0)
    .map((x) => ({ ...x, gain: -x.impact }))
    .sort((a, b) => a.weight - b.weight);

  // The estimate if every document gap were closed, so a weak score from an
  // incomplete file isn't mistaken for a weak profile.
  const docGap = df.factors.filter((x) => x.weight < 0 && x.fixable).reduce((s, x) => s + x.weight, 0);
  const potential = clamp(sigmoid(base + total - docGap), MIN_P, MAX_P);

  // Fewest fixes (biggest first) that lift the file into the next band.
  let next = null;
  const current = band(probability);
  const nextBand = BANDS[BANDS.indexOf(current) + 1];
  if (nextBand) {
    let sum = total;
    for (let i = 0; i < improvements.length; i++) {
      sum -= improvements[i].weight;
      if (clamp(sigmoid(base + sum), MIN_P, MAX_P) >= nextBand.min) {
        next = { band: nextBand, fixes: improvements.slice(0, i + 1) };
        break;
      }
    }
  }

  const readiness = df.required.length ? (df.required.length - df.missingRequired.length) / df.required.length : 1;

  return {
    destinationId,
    destination: dest,
    probability,
    band: current,
    potential,
    potentialBand: band(potential),
    next,
    baseline: dest.baseApproval,
    confidence: confidenceOf(profile, dest.baseQuality),
    readiness,
    missingRequired: df.missingRequired,
    checklist: {
      required: df.required.map((t) => ({ type: t, have: df.byType.has(t), docs: df.byType.get(t) ?? [] })),
      recommended: df.recommended.map((t) => ({ type: t, have: df.byType.has(t), docs: df.byType.get(t) ?? [] })),
    },
    factors: factors.sort((a, b) => Math.abs(b.weight) - Math.abs(a.weight)),
    improvements,
  };
}

// Users see bands, not percentages: the factor weights are judgement calls,
// so a precise-looking number would promise accuracy the model doesn't have.
export const BANDS = [
  { id: "high_risk", label: "High risk", tone: "bad", min: 0 },
  { id: "needs_work", label: "Needs work", tone: "warn", min: 0.35 },
  { id: "fair", label: "Fair", tone: "ok", min: 0.55 },
  { id: "strong", label: "Strong", tone: "good", min: 0.75 },
];

export function band(p) {
  return [...BANDS].reverse().find((b) => p >= b.min);
}

// How much a single factor matters, judged on its own weight (log-odds) so the
// label doesn't depend on how weak or strong the rest of the file is.
export function impactLevel(weight) {
  const a = Math.abs(weight);
  if (a >= 0.4) return "High";
  if (a >= 0.2) return "Medium";
  return "Low";
}

// Shown beside the band: a strong band never hides a missing required paper.
export function missingRequiredWarning(a) {
  const n = a.missingRequired.length;
  if (!n) return null;
  const names = a.missingRequired.map((t) => DOC_TYPES[t]?.label ?? t).join(", ");
  return `${n} required document${n === 1 ? "" : "s"} missing: ${names}. Most embassies will not accept a file without ${n === 1 ? "it" : "them"}.`;
}
