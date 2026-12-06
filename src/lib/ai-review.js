// Optional document review with Claude. Runs only when the user clicks
// "Review with Claude" and has saved their own Anthropic API key. The key and
// the documents go straight from the browser to api.anthropic.com.

import Anthropic from "@anthropic-ai/sdk";
import { DESTINATIONS, DOC_TYPES } from "./destinations.js";
import { contentBlockFor } from "./files.js";
import { pdfText } from "./intake/pdf-text.js";
import { assertNotDemo, isCurrentReview } from "./storage.js";

export { isCurrentReview };

const MODEL = "claude-opus-5-5";
const MAX_TOTAL_BYTES = 24 * 1024 * 1024; // stay under the 32 MB request limit after base64

const REVIEW_SCHEMA = {
  type: "object",
  additionalProperties: false,
  required: ["readiness", "readiness_reason", "summary", "strengths", "red_flags", "inconsistencies", "document_findings", "next_steps"],
  properties: {
    readiness: { type: "string", enum: ["high_risk", "needs_work", "fair", "strong"] },
    readiness_reason: { type: "string", description: "One sentence: the main reason for this readiness level" },
    summary: { type: "string" },
    strengths: { type: "array", items: { type: "string" } },
    red_flags: { type: "array", items: { type: "string" } },
    inconsistencies: { type: "array", items: { type: "string" } },
    document_findings: {
      type: "array",
      items: {
        type: "object",
        additionalProperties: false,
        required: ["document", "status", "notes"],
        properties: {
          document: { type: "string" },
          status: { type: "string", enum: ["ok", "concern", "problem", "unreadable"] },
          notes: { type: "string" },
        },
      },
    },
    next_steps: { type: "array", items: { type: "string" } },
  },
};

const SYSTEM = `You are an experienced visa consultant reviewing a short-stay visit visa file for a Pakistani passport holder.
Assess the file the way a consular officer would: ties to Pakistan, financial credibility, purpose of travel, travel history, and completeness and consistency of documents.
Check documents against each other (names, dates, salary on payslips vs bank credits vs employment letter, leave dates vs trip dates, balances vs trip cost) and flag anything an officer would question, such as unexplained lump-sum deposits.
Be candid and specific. Do not invent facts that are not in the documents or profile; if something cannot be read or verified, say so.
readiness is your judgement of how ready this file is, as it stands: high_risk (likely refusal), needs_work, fair, or strong. Do not give a percentage or promise an outcome.`;

async function documentBlocks(docs) {
  const blocks = [];
  const skipped = [];
  const names = []; // file name per block index, to name a file the API rejects
  let total = 0;
  for (const doc of docs) {
    if (total + doc.size > MAX_TOTAL_BYTES) {
      skipped.push(`${doc.name} (size limit reached)`);
      continue;
    }
    // The API rejects the whole request for one bad PDF, so leave such files out.
    if (
      doc.mimeType === "application/pdf" &&
      !(await pdfText(doc.blob).then(
        () => true,
        () => false,
      ))
    ) {
      skipped.push(`${doc.name} (damaged or password-protected PDF)`);
      continue;
    }
    const title = `${DOC_TYPES[doc.type]?.label ?? doc.type}: ${doc.name}`;
    const block = await contentBlockFor(doc, title);
    if (!block) {
      skipped.push(`${doc.name} (unsupported file type)`);
      continue;
    }
    total += doc.size;
    names[blocks.length + 1] = doc.name;
    blocks.push({ type: "text", text: `Document — ${title}` }, block);
  }
  return { blocks, skipped, names };
}

export async function reviewWithClaude({ apiKey, destinationId, profile, documents, assessment }) {
  if (!apiKey) throw new Error("Add your Anthropic API key in the dashboard settings first.");
  // Checked here, not only in the UI, so no screen can send sample-mode data.
  await assertNotDemo();
  const dest = DESTINATIONS[destinationId];
  const client = new Anthropic({ apiKey, dangerouslyAllowBrowser: true });

  const { blocks, skipped, names } = await documentBlocks(documents);
  const checklist = {
    required_missing: assessment.checklist.required.filter((c) => !c.have).map((c) => DOC_TYPES[c.type]?.label ?? c.type),
    recommended_missing: assessment.checklist.recommended.filter((c) => !c.have).map((c) => DOC_TYPES[c.type]?.label ?? c.type),
  };

  const request = `Destination: ${dest.name}.
Applicant profile (self-reported): ${JSON.stringify(profile, null, 2)}
Checklist gaps: ${JSON.stringify(checklist, null, 2)}
Rule-based readiness for reference: ${assessment.band.label}.
${skipped.length ? `Files not attached: ${skipped.join("; ")}.` : ""}
Review the attached documents and return your assessment.`;

  const stream = client.beta.messages.stream({
    model: MODEL,
    max_tokens: 64000,
    betas: ["server-side-fallback-2026-07-01"],
    fallbacks: "default",
    output_config: { effort: "high", format: { type: "json_schema", schema: REVIEW_SCHEMA } },
    system: SYSTEM,
    messages: [{ role: "user", content: [...blocks, { type: "text", text: request }] }],
  });
  let message;
  try {
    message = await stream.finalMessage();
  } catch (err) {
    // pdf.js opened it but the API did not. The error names the block as messages.0.content.N.
    const i = err instanceof Anthropic.BadRequestError && err.message.match(/messages\.0\.content\.(\d+)\.pdf/)?.[1];
    if (i && names[i])
      throw new Error(`Claude couldn't open ${names[i]}. It may be damaged or password-protected. Delete it or add a fresh copy, then run the review again.`);
    throw err;
  }

  if (message.stop_reason === "refusal") {
    throw new Error("Claude declined to review this file. Try removing unrelated documents and run it again.");
  }
  if (message.stop_reason === "max_tokens") {
    throw new Error("The review was cut off before it finished. Try again with fewer documents.");
  }
  const text = message.content
    .filter((b) => b.type === "text")
    .map((b) => b.text)
    .join("");
  let review;
  try {
    review = JSON.parse(text);
  } catch {
    throw new Error("Could not read Claude's response. Please try again.");
  }
  if (!isCurrentReview(review)) throw new Error("Claude's answer was incomplete or out of range. Please try again.");
  return { ...review, skipped, model: message.model, reviewedAt: Date.now() };
}

export function describeApiError(err) {
  if (err instanceof Anthropic.AuthenticationError) return "Your API key was rejected. Check it in the dashboard settings.";
  if (err instanceof Anthropic.RateLimitError) return "Rate limited by the API. Wait a minute and try again.";
  if (err instanceof Anthropic.BadRequestError) return `The API rejected the request: ${err.message}`;
  if (err instanceof Anthropic.APIConnectionError) return "Could not reach api.anthropic.com. Check your connection.";
  if (err instanceof Anthropic.APIError) return `API error (${err.status ?? "unknown"}): ${err.message}`;
  return err?.message ?? String(err);
}
