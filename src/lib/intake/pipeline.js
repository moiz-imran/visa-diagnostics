// Drop-anything intake: unpack → de-duplicate → classify and read locally →
// save. Then, only after the user confirms the list, Claude reads whatever is
// still unclear. Browser only.

import { unpack } from "./unpack.js";
import { classifyByName, classifyByText, combine, CONFIDENT } from "./classify.js";
import { extractFields } from "./extract.js";
import { pdfText } from "./pdf-text.js";
import { extractWithClaude, makeClient } from "./ai-extract.js";
import { sha256 } from "../files.js";
import { documents, assertNotDemo } from "../storage.js";

// Types whose dates or amounts feed the estimate; worth reading even when
// the file name already told us what they are.
const FIELD_TYPES = new Set(["passport", "bank_statement", "bank_letter", "salary_slips", "employment_letter", "flight_reservation", "prior_visas"]);
const AI_CONCURRENCY = 3;

async function pool(items, size, fn) {
  let next = 0;
  await Promise.all(
    Array.from({ length: Math.min(size, items.length) }, async () => {
      while (next < items.length) await fn(items[next++]);
    }),
  );
}

/**
 * Offline pass: unpack, de-duplicate, classify and read locally, then save.
 * Nothing leaves the browser here. Files the offline pass could not read well
 * come back as `aiCandidates`; the caller asks the user before readWithClaude.
 * @param {{file: File, path?: string}[]} inputs
 * @param {{demo?: boolean, onProgress?: (p: object) => void}} opts
 *   demo: these are the packaged sample files (tagged so they can be cleared).
 */
export async function processInputs(inputs, { demo = false, onProgress = () => {} } = {}) {
  if (!demo) await assertNotDemo();
  onProgress({ stage: "unpacking" });
  const { files, skipped } = await unpack(inputs);

  const existing = await documents.list();
  const known = new Set(existing.map((d) => d.hash).filter(Boolean));
  const duplicates = [];
  const added = [];
  const aiCandidates = [];

  let done = 0;
  const total = files.length;
  for (const { file, path } of files) {
    onProgress({ stage: "reading", done, total, current: path });
    const hash = await sha256(file);
    if (known.has(hash)) {
      duplicates.push(path);
      done++;
      continue;
    }
    known.add(hash);

    const byName = classifyByName(path);
    let text = "";
    let pages;
    if (file.type === "application/pdf") {
      try {
        ({ text, pages } = await pdfText(file));
      } catch {
        // Encrypted or malformed PDFs fall back to the name. The path is not logged.
      }
    }
    const guess = combine(byName, classifyByText(text));
    const hasText = text.replace(/\s/g, "").length > 40;
    const fields = guess && hasText ? extractFields(text, guess.type) : {};
    const type = guess?.type ?? "unsorted";
    const doc = await documents.add({
      type,
      file,
      meta: {
        path,
        hash,
        pages,
        classifiedBy: guess?.source ?? "none",
        confidence: type === "unsorted" ? 0 : guess.confidence,
        ...(demo ? { sample: true } : {}),
        ...fields,
      },
    });
    added.push(doc);
    // Claude could read what the offline pass couldn't: unknown files,
    // low-confidence guesses, and scans/photos whose dates or amounts matter.
    if (!demo && (!guess || guess.confidence < CONFIDENT || (!hasText && FIELD_TYPES.has(guess.type)))) aiCandidates.push(doc);
    done++;
  }
  onProgress({ stage: "done" });

  return {
    added,
    duplicates,
    skipped,
    needsLabel: added.filter((d) => d.type === "unsorted" || d.confidence < CONFIDENT),
    aiCandidates,
  };
}

/**
 * Sends saved documents to Claude. Call only after the user confirmed this
 * exact list. Updates each document in place.
 * @param {object[]} queued saved documents (from processInputs().aiCandidates).
 *   Files deleted or labelled by the user since are skipped.
 */
export async function readWithClaude(queued, { apiKey, onProgress = () => {} }) {
  await assertNotDemo();
  // The confirmed list is a snapshot. Send only files still stored and not
  // labelled by the user since, and compare against their current state.
  const current = new Map((await documents.list()).map((d) => [d.id, d]));
  const docs = queued.map((d) => current.get(d.id)).filter((d) => d && d.classifiedBy !== "user");
  const client = makeClient(apiKey);
  const aiErrors = [];
  let aiDone = 0;
  onProgress({ stage: "ai", done: 0, total: docs.length });
  // The user can still delete or label files while earlier ones are in flight.
  const stillQueued = async (id) => {
    const d = (await documents.list()).find((x) => x.id === id);
    return d && d.classifiedBy !== "user" ? d : null;
  };
  await pool(docs, AI_CONCURRENCY, async (queuedDoc) => {
    let doc = queuedDoc;
    try {
      doc = await stillQueued(doc.id);
      if (!doc) return;
      const ai = await extractWithClaude(client, doc);
      doc = await stillQueued(doc.id);
      if (!doc) return;
      // Claude's reading wins when it is at least as sure as the offline guess.
      const useAi = ai.type && (doc.type === "unsorted" || ai.confidence >= doc.confidence);
      await documents.update(doc.id, {
        ...(useAi ? { type: ai.type, classifiedBy: "ai", confidence: ai.confidence } : {}),
        covers: ai.covers?.length ? ai.covers : undefined,
        description: ai.description,
        ...ai.fields,
      });
    } catch (err) {
      aiErrors.push({ name: queuedDoc.name, message: err?.message ?? String(err) });
    } finally {
      onProgress({ stage: "ai", done: ++aiDone, total: docs.length, current: queuedDoc.name });
    }
  });
  onProgress({ stage: "done" });
  return { aiErrors };
}
