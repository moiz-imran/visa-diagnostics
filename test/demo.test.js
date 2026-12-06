import { test, beforeEach } from "vitest";
import assert from "node:assert/strict";

// Minimal chrome.storage.local stand-in; set before the modules load.
const store = {};
globalThis.chrome = {
  runtime: { getURL: (p) => `chrome-extension://test/${p}` },
  storage: {
    local: {
      get: async (key) => ({ [key]: store[key] }),
      set: async (obj) => {
        Object.assign(store, obj);
      },
      remove: async (key) => {
        delete store[key];
      },
    },
  },
};

const { isCurrentReview, demoActive, documents } = await import("../src/lib/storage.js");
const { reviewWithClaude } = await import("../src/lib/ai-review.js");
const { extractWithClaude, makeClient } = await import("../src/lib/intake/ai-extract.js");
const { processInputs, readWithClaude } = await import("../src/lib/intake/pipeline.js");
const { assess } = await import("../src/lib/scoring.js");
const { sampleInputs, SAMPLE_FILES } = await import("../src/lib/demo/sample.js");

const realFetch = globalThis.fetch;
beforeEach(() => {
  for (const k of Object.keys(store)) delete store[k];
  globalThis.fetch = realFetch;
});

// Fails the test if anything tries to reach the network.
function forbidNetwork() {
  globalThis.fetch = () => assert.fail("no request may be sent while the demo is active");
}

const doc = { name: "scan.jpg", mimeType: "image/jpeg", size: 3, blob: new Blob(["abc"], { type: "image/jpeg" }) };

test("demo mode blocks the AI review even with a saved key", async () => {
  store.sampleData = { profile: {} };
  store.settings = { apiKey: "sk-ant-test" };
  forbidNetwork();
  assert.equal(await demoActive(), true);
  const assessment = assess({ destinationId: "schengen" });
  await assert.rejects(
    reviewWithClaude({ apiKey: "sk-ant-test", destinationId: "schengen", profile: {}, documents: [doc], assessment }),
    /Sample data is loaded/,
  );
});

test("demo mode blocks AI intake even with a saved key", async () => {
  store.sampleData = { profile: {} };
  forbidNetwork();
  await assert.rejects(extractWithClaude(makeClient("sk-ant-test"), doc), /Sample data is loaded/);
  await assert.rejects(readWithClaude([doc], { apiKey: "sk-ant-test" }), /Sample data is loaded/);
});

test("the sample documents are generated in memory, with no network request", () => {
  forbidNetwork();
  const inputs = sampleInputs(new Date("2026-12-06T12:00:00Z"));
  assert.deepEqual(
    inputs.map((i) => i.path),
    SAMPLE_FILES,
  );
  for (const { file } of inputs) {
    assert.ok(file instanceof File);
    assert.equal(file.type, "application/pdf");
    assert.ok(file.size > 0);
  }
});

test("demo mode blocks adding real files", async () => {
  store.sampleData = { profile: {} };
  const file = new File(["%PDF-1.4"], "passport.pdf", { type: "application/pdf" });
  await assert.rejects(processInputs([{ file, path: "passport.pdf" }]), /Sample data is loaded/);
});

const current = {
  readiness: "fair",
  readiness_reason: "Mostly complete.",
  summary: "Mostly complete.",
  strengths: [],
  red_flags: [],
  inconsistencies: [],
  document_findings: [],
  next_steps: [],
};

test("legacy reviews with an approval estimate or a 0-100 score are not shown", () => {
  assert.equal(isCurrentReview(current), true);
  assert.equal(isCurrentReview({ ...current, readiness: undefined, estimated_approval_percent: 70 }), false);
  assert.equal(isCurrentReview({ ...current, estimated_approval_percent: 70 }), false);
  assert.equal(isCurrentReview({ ...current, readiness: undefined, readiness_score: 72 }), false);
  assert.equal(isCurrentReview(null), false);
});

test("AI readiness must be one of the band ids", () => {
  for (const ok of ["high_risk", "needs_work", "fair", "strong"]) assert.equal(isCurrentReview({ ...current, readiness: ok }), true, ok);
  for (const bad of ["Strong", "ready", 72, ""]) assert.equal(isCurrentReview({ ...current, readiness: bad }), false, String(bad));
});

test("a stale confirmation queue skips deleted files and keeps user labels", async () => {
  // PDFs: node has no createImageBitmap for images.
  const pdf = new Blob(["%PDF-1.4"], { type: "application/pdf" });
  const queued = (id) => ({ id, name: `${id}.pdf`, mimeType: "application/pdf", size: pdf.size, blob: pdf, type: "unsorted", confidence: 0 });
  const userLabel = (d) => ({ ...d, type: "bank_statement", classifiedBy: "user", confidence: 1 });
  const [kept, relabelled, removed, inFlight, b, c, lateRemoved, lateLabelled] = [
    "kept",
    "relabelled",
    "removed",
    "inFlight",
    "b",
    "c",
    "lateRemoved",
    "lateLabelled",
  ].map(queued);
  // IndexedDB is not in node: stand in for the stored state after the user acted.
  // Before Send: "removed" is gone and "relabelled" has a user label.
  let stored = [kept, userLabel(relabelled), inFlight, b, c, lateRemoved, lateLabelled];
  const updates = [];
  const { list, update } = documents;
  documents.list = async () => stored;
  documents.update = async (id) => {
    updates.push(id);
  };
  const sent = [];
  globalThis.fetch = async (_url, init) => {
    const body = String(init?.body ?? "");
    sent.push(body.match(/File name: (\w+)\.pdf/)[1]);
    // During the send: the user labels a file in flight, deletes one and labels one still waiting.
    if (sent.length === 1) stored = [kept, userLabel(relabelled), userLabel(inFlight), b, c, userLabel(lateLabelled)];
    if (body.includes("kept.pdf")) {
      // 400 is not retried by the SDK, so the file costs exactly one request.
      return new Response(JSON.stringify({ type: "error", error: { type: "invalid_request_error", message: "stub" } }), {
        status: 400,
        headers: { "content-type": "application/json" },
      });
    }
    const answer = { type: "passport", confidence: 0.9, covers: [], description: "stub", fields: {} };
    return new Response(
      JSON.stringify({
        id: "msg_stub",
        type: "message",
        role: "assistant",
        model: "stub",
        stop_reason: "end_turn",
        content: [{ type: "text", text: JSON.stringify(answer) }],
        usage: { input_tokens: 1, output_tokens: 1 },
      }),
      { status: 200, headers: { "content-type": "application/json" } },
    );
  };
  try {
    const { aiErrors } = await readWithClaude([kept, relabelled, removed, inFlight, b, c, lateRemoved, lateLabelled], { apiKey: "sk-ant-test" });
    assert.deepEqual(sent.sort(), ["b", "c", "inFlight", "kept"], "files deleted or labelled before their turn are not sent");
    assert.deepEqual(
      aiErrors.map((e) => e.name),
      ["kept.pdf"],
    );
    assert.deepEqual(updates.sort(), ["b", "c"], "a file labelled while in flight keeps the user's label");
  } finally {
    Object.assign(documents, { list, update });
  }
});
