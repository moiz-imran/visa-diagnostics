import { test } from "vitest";
import assert from "node:assert/strict";
import { assess, band, missingRequiredWarning } from "../src/lib/scoring.js";
import { checklistFor } from "../src/lib/destinations.js";

const now = new Date("2026-10-11");

const strongProfile = {
  employment: "government",
  yearsInJob: 5,
  taxFiler: true,
  monthlyIncomePkr: 600000,
  bankBalancePkr: 5000000,
  maritalStatus: "married",
  childrenStayingHome: true,
  ownsProperty: true,
  strongVisasHeld: 2,
  otherCountriesVisited: 4,
  tripPurpose: "tourism",
  tripStart: "2026-12-01",
  tripEnd: "2026-12-10",
  age: 40,
};

function docsFor(destinationId, profile, { withRecommended = false } = {}) {
  const { required, recommended } = checklistFor(destinationId, profile);
  return [...required, ...(withRecommended ? recommended : [])].map((type) => ({
    type,
    name: `${type}.pdf`,
    size: 1000,
    ...(type === "passport" ? { expiryDate: "2030-01-01" } : {}),
    ...(type === "bank_statement" ? { issueDate: "2026-10-01", monthsCovered: 6 } : {}),
  }));
}

test("empty profile returns the baseline minus missing documents", () => {
  const a = assess({ destinationId: "schengen", now });
  assert.ok(a.probability < a.baseline, "missing required docs should lower the score");
  assert.equal(a.readiness, 0);
});

test("strong, complete applicant scores high", () => {
  const a = assess({ destinationId: "schengen", profile: strongProfile, documents: docsFor("schengen", strongProfile), now });
  assert.ok(a.probability >= 0.85, `got ${a.probability}`);
  assert.equal(a.readiness, 1);
  assert.equal(band(a.probability).tone, "good");
});

test("weak applicant scores low", () => {
  const profile = {
    employment: "unemployed",
    taxFiler: false,
    bankBalancePkr: 100000,
    largeRecentDeposit: true,
    strongVisasHeld: 0,
    otherCountriesVisited: 0,
    refusalsThisDestination: 2,
    tripPurpose: "tourism",
    tripStart: "2026-12-01",
    tripEnd: "2027-01-20",
    age: 23,
    maritalStatus: "single",
  };
  const a = assess({ destinationId: "schengen", profile, documents: docsFor("schengen", profile), now });
  assert.ok(a.probability <= 0.1, `got ${a.probability}`);
});

test("probability is clamped", () => {
  const a = assess({ destinationId: "uk", profile: { overstayOrDeportation: true, employment: "unemployed" }, now });
  assert.ok(a.probability >= 0.03);
  const b = assess({ destinationId: "uae", profile: strongProfile, documents: docsFor("uae", strongProfile), now });
  assert.ok(b.probability <= 0.95);
});

test("passport expiring too soon is flagged", () => {
  const docs = docsFor("schengen", strongProfile).map((d) => (d.type === "passport" ? { ...d, expiryDate: "2027-01-15" } : d));
  const a = assess({ destinationId: "schengen", profile: strongProfile, documents: docs, now });
  assert.ok(a.factors.some((f) => f.id === "passport_validity"));
  assert.equal(a.improvements[0].id, "passport_validity");
});

test("uploading a missing document raises the score", () => {
  const profile = { employment: "salaried", tripPurpose: "tourism" };
  const all = docsFor("uk", profile);
  const without = all.filter((d) => d.type !== "bank_statement");
  const before = assess({ destinationId: "uk", profile, documents: without, now });
  const after = assess({ destinationId: "uk", profile, documents: all, now });
  assert.ok(after.probability > before.probability);
});

test("circumstance documents are required for Schengen but only recommended for the US", () => {
  const profile = { employment: "salaried", maritalStatus: "married" };
  assert.ok(checklistFor("schengen", profile).required.includes("employment_letter"));
  assert.ok(checklistFor("schengen", profile).required.includes("marriage_cert"));
  assert.ok(!checklistFor("us", profile).required.includes("employment_letter"));
  assert.ok(checklistFor("us", profile).recommended.includes("employment_letter"));
});

test("stale bank letter is flagged", () => {
  const docs = [...docsFor("schengen", strongProfile), { type: "bank_letter", name: "b.pdf", size: 1, issueDate: "2026-06-01" }];
  const a = assess({ destinationId: "schengen", profile: strongProfile, documents: docs, now });
  assert.ok(a.factors.some((f) => f.id === "stale_bank_letter"));
});

test("potential shows the score once document gaps are closed", () => {
  const profile = { employment: "salaried", taxFiler: true, tripPurpose: "tourism" };
  const empty = assess({ destinationId: "schengen", profile, now });
  const full = assess({ destinationId: "schengen", profile, documents: docsFor("schengen", profile, { withRecommended: true }), now });
  assert.ok(empty.potential > empty.probability);
  assert.ok(Math.abs(empty.potential - full.probability) < 0.005, `${empty.potential} vs ${full.probability}`);
});

test("every destination documents where its baseline comes from", async () => {
  const { DESTINATIONS } = await import("../src/lib/destinations.js");
  for (const [id, d] of Object.entries(DESTINATIONS)) {
    assert.ok(d.baseApproval > 0 && d.baseApproval < 1, id);
    assert.ok(["official", "reported", "proxy", "agency", "none"].includes(d.baseQuality), id);
    assert.ok(d.baseSource && d.baseAsOf, id);
    if (d.baseQuality !== "none") assert.match(d.baseUrl, /^https:\/\//, id);
  }
});

test("weak baseline data caps confidence", () => {
  const full = {
    employment: "salaried",
    taxFiler: true,
    monthlyIncomePkr: 1,
    bankBalancePkr: 1,
    maritalStatus: "married",
    strongVisasHeld: 0,
    otherCountriesVisited: 0,
    tripStart: "2026-12-01",
    tripEnd: "2026-12-10",
    tripPurpose: "tourism",
    age: 30,
  };
  assert.equal(assess({ destinationId: "schengen", profile: full, now }).confidence, "medium");
  assert.equal(assess({ destinationId: "canada", profile: full, now }).confidence, "low");
  assert.equal(assess({ destinationId: "uae", profile: full, now }).confidence, "very low");
});

test("readiness bands and impact levels", async () => {
  const { BANDS, impactLevel } = await import("../src/lib/scoring.js");
  assert.deepEqual(
    BANDS.map((b) => b.label),
    ["High risk", "Needs work", "Fair", "Strong"],
  );
  assert.equal(band(0.2).label, "High risk");
  assert.equal(band(0.35).label, "Needs work");
  assert.equal(band(0.6).label, "Fair");
  assert.equal(band(0.9).label, "Strong");
  assert.equal(impactLevel(-0.45), "High"); // a missing required document
  assert.equal(impactLevel(0.3), "Medium"); // tax filer
  assert.equal(impactLevel(-0.1), "Low"); // a missing recommended document
});

test("next band names the fewest fixes that get there", () => {
  const a = assess({ destinationId: "schengen", profile: strongProfile, documents: [], now });
  assert.ok(a.next, "an incomplete file should have a next band");
  assert.ok(a.next.fixes.length >= 1);
  const fixed = new Set(a.next.fixes.map((f) => f.docType).filter(Boolean));
  const docs = docsFor("schengen", strongProfile, { withRecommended: true }).filter((d) => fixed.has(d.type));
  const after = assess({ destinationId: "schengen", profile: strongProfile, documents: docs, now });
  assert.ok(["fair", "strong", "needs_work", "high_risk"].includes(after.band.id));
  assert.ok(BANDS_INDEX(after.band) >= BANDS_INDEX(a.next.band), `${after.band.label} vs ${a.next.band.label}`);
});
const BANDS_INDEX = (b) => ["high_risk", "needs_work", "fair", "strong"].indexOf(b.id);

test("a strong complete file has no next band", () => {
  const a = assess({ destinationId: "schengen", profile: strongProfile, documents: docsFor("schengen", strongProfile, { withRecommended: true }), now });
  assert.equal(a.band.id, "strong");
  assert.equal(a.next, null);
});

test("each missing document counts the same, however many are missing", () => {
  const all = docsFor("schengen", strongProfile);
  const a = assess({ destinationId: "schengen", profile: strongProfile, documents: all.slice(0, 2), now });
  const b = assess({ destinationId: "schengen", profile: strongProfile, documents: all.slice(0, 3), now });
  const miss = (x) => x.factors.filter((f) => f.id.startsWith("missing_") && !f.minor);
  assert.equal(miss(a).length - miss(b).length, 1);
  assert.ok(miss(a).every((f) => f.weight === -0.45));
});

test("UAE: families and repeat visitors fare much better than first-time solo applicants", () => {
  const base = {
    employment: "salaried",
    yearsInJob: 3,
    taxFiler: true,
    monthlyIncomePkr: 200000,
    bankBalancePkr: 1500000,
    tripPurpose: "tourism",
    tripStart: "2026-12-01",
    tripEnd: "2026-12-07",
    age: 30,
    otherCountriesVisited: 0,
  };
  const docs = docsFor("uae", base);
  const solo = assess({ destinationId: "uae", profile: base, documents: docs, now });
  const family = assess({ destinationId: "uae", profile: { ...base, maritalStatus: "married", travellingWithFamily: true }, documents: docs, now });
  const repeat = assess({ destinationId: "uae", profile: { ...base, visitedDestinationBefore: true }, documents: docs, now });
  assert.ok(family.probability > solo.probability + 0.1);
  assert.ok(repeat.probability > solo.probability + 0.1);
  assert.ok(["fair", "strong"].includes(family.band.id), family.band.id);
  // Family travel only carries weight where the destination defines it.
  const schengen = assess({ destinationId: "schengen", profile: { ...base, travellingWithFamily: true }, now });
  assert.ok(!schengen.factors.some((f) => f.id === "family_travel"));
});

test("UAE requires a bank statement and recommends an education certificate", () => {
  const { required, recommended } = checklistFor("uae", {});
  assert.ok(required.includes("bank_statement"));
  assert.ok(recommended.includes("education_certificate"));
});

test("a missing required document is flagged even when the band is high", () => {
  const docs = docsFor("schengen", strongProfile, { withRecommended: true }).filter((d) => d.type !== "passport");
  const a = assess({ destinationId: "schengen", profile: strongProfile, documents: docs, now });
  assert.deepEqual(a.missingRequired, ["passport"]);
  assert.match(missingRequiredWarning(a), /1 required document missing: Passport/);
  const full = assess({ destinationId: "schengen", profile: strongProfile, documents: docsFor("schengen", strongProfile, { withRecommended: true }), now });
  assert.equal(missingRequiredWarning(full), null);
});
