// Classify one document and pull out its key facts with Claude. Used for
// scans, photos and anything the offline pass couldn't place.

import Anthropic from "@anthropic-ai/sdk";
import { DOC_TYPES } from "../destinations.js";
import { contentBlockFor } from "../files.js";
import { assertNotDemo } from "../storage.js";

const MODEL = "claude-opus-5-5";
const TYPE_IDS = [...Object.keys(DOC_TYPES), "other"];
const DATE = { type: "string", description: "YYYY-MM-DD, or empty string if not present" };
const TEXT = { type: "string", description: "Empty string if not present" };

const SCHEMA = {
  type: "object",
  additionalProperties: false,
  required: ["type", "also_contains", "confidence", "description", "holder_name", "fields"],
  properties: {
    type: { type: "string", enum: TYPE_IDS },
    also_contains: {
      type: "array",
      items: { type: "string", enum: TYPE_IDS },
      description: "Other document types included in the same file, e.g. a single PDF with several scans",
    },
    confidence: { type: "number", description: "0 to 1" },
    description: { type: "string", description: "Under 12 words, e.g. 'HBL account statement, Apr-Sep 2026'" },
    holder_name: { type: "string", description: "Name of the person the document belongs to, as printed; empty if none" },
    fields: {
      type: "object",
      additionalProperties: false,
      required: [
        "expiry_date",
        "issue_date",
        "date_of_birth",
        "period_start",
        "period_end",
        "job_start_date",
        "departure_date",
        "return_date",
        "balance",
        "currency",
        "monthly_salary",
        "marital_status",
        "visa_country",
        "destination_country",
        "large_unexplained_deposit",
      ],
      properties: {
        expiry_date: DATE,
        issue_date: DATE,
        date_of_birth: DATE,
        period_start: { ...DATE, description: "Bank statement start date" },
        period_end: { ...DATE, description: "Bank statement end date" },
        job_start_date: { ...DATE, description: "Employment start / date of joining" },
        departure_date: { ...DATE, description: "Outbound flight or trip start" },
        return_date: { ...DATE, description: "Return flight or trip end" },
        balance: { type: "string", description: "Closing or certified balance as plain digits, e.g. '2450000'; empty if none" },
        currency: { type: "string", description: "ISO code of balance/salary, e.g. PKR, USD; empty if none" },
        monthly_salary: { type: "string", description: "Monthly net salary as plain digits; empty if none" },
        marital_status: { type: "string", enum: ["", "single", "married", "divorced", "widowed"] },
        visa_country: { ...TEXT, description: "For a visa copy: which country or 'Schengen'" },
        destination_country: { ...TEXT, description: "For bookings, invitations, insurance: destination country" },
        large_unexplained_deposit: {
          type: "boolean",
          description: "Bank statements only: a large one-off credit shortly before the statement end with no evident source",
        },
      },
    },
  },
};

const SYSTEM = `You sort supporting documents for a short-stay visa application by a Pakistani applicant.
Identify what the document is and extract only facts that are printed on it. Never guess a value; leave it empty.
Document type ids:
${Object.entries(DOC_TYPES)
  .map(([id, d]) => `- ${id}: ${d.label}`)
  .join("\n")}
- other: anything else`;

const num = (s) => {
  const n = Number(String(s ?? "").replace(/[^\d.]/g, ""));
  return Number.isFinite(n) && n > 0 ? n : undefined;
};
const date = (s) => (/^\d{4}-\d{2}-\d{2}$/.test(s ?? "") ? s : undefined);

// Map the model's snake_case output onto the field names used elsewhere.
export function normaliseExtraction(r) {
  const f = r.fields ?? {};
  const out = {
    type: r.type === "other" ? null : r.type,
    covers: (r.also_contains ?? []).filter((t) => t !== "other" && t !== r.type),
    confidence: Math.max(0, Math.min(1, Number(r.confidence) || 0)),
    description: r.description || undefined,
    fields: {
      holderName: r.holder_name || undefined,
      expiryDate: date(f.expiry_date),
      issueDate: date(f.issue_date) ?? date(f.period_end),
      dateOfBirth: date(f.date_of_birth),
      periodStart: date(f.period_start),
      periodEnd: date(f.period_end),
      jobStartDate: date(f.job_start_date),
      departureDate: date(f.departure_date),
      returnDate: date(f.return_date),
      balance: num(f.balance),
      monthlySalary: num(f.monthly_salary),
      currency: f.currency ? f.currency.toUpperCase() : undefined,
      maritalStatus: f.marital_status || undefined,
      visaCountry: f.visa_country || undefined,
      destinationCountry: f.destination_country || undefined,
      largeUnexplainedDeposit: f.large_unexplained_deposit || undefined,
    },
  };
  if (out.fields.periodStart && out.fields.periodEnd) {
    const [ya, ma, da] = out.fields.periodStart.split("-").map(Number);
    const [yb, mb, db] = out.fields.periodEnd.split("-").map(Number);
    out.fields.monthsCovered = Math.max(0, Math.round((yb - ya) * 12 + (mb - ma) + (db - da + 1) / 30));
  }
  for (const k of Object.keys(out.fields)) if (out.fields[k] === undefined) delete out.fields[k];
  return out;
}

export async function extractWithClaude(client, doc) {
  await assertNotDemo();
  const block = await contentBlockFor(doc, doc.name);
  if (!block) throw new Error("This image format can't be read. Save it as JPG or PDF.");
  const message = await client.beta.messages.create({
    model: MODEL,
    max_tokens: 8000,
    betas: ["server-side-fallback-2026-07-01"],
    fallbacks: "default",
    output_config: { effort: "low", format: { type: "json_schema", schema: SCHEMA } },
    system: SYSTEM,
    messages: [
      { role: "user", content: [block, { type: "text", text: `File name: ${doc.name.split(/[\\/]/).pop()}\nClassify this document and extract its fields.` }] },
    ],
  });
  if (message.stop_reason === "refusal") throw new Error("Claude declined to read this file.");
  if (message.stop_reason === "max_tokens") throw new Error("Claude's answer was cut off.");
  const text = message.content
    .filter((b) => b.type === "text")
    .map((b) => b.text)
    .join("");
  return normaliseExtraction(JSON.parse(text));
}

export function makeClient(apiKey) {
  return new Anthropic({ apiKey, dangerouslyAllowBrowser: true });
}
