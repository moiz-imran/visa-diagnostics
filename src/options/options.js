import { DESTINATIONS, DOC_TYPES } from "../lib/destinations.js";
import { assess, missingRequiredWarning } from "../lib/scoring.js";
import { bandMeter, nextStepLine, impactChip, mark } from "../lib/readiness-ui.js";
import { documents, getProfile, saveProfile, getSettings, saveSettings, saveReview } from "../lib/storage.js";
import { reviewWithClaude, describeApiError } from "../lib/ai-review.js";
import { h, formatBytes } from "../lib/dom.js";
import { SAMPLE_PROFILE, sampleInputs } from "../lib/demo/sample.js";
import { processInputs, readWithClaude } from "../lib/intake/pipeline.js";
import { filesFromDataTransfer } from "../lib/intake/unpack.js";
import { suggestProfile } from "../lib/intake/suggest.js";
import { CONFIDENT } from "../lib/intake/classify.js";

const main = document.getElementById("main");
const side = document.getElementById("side");
const cover = document.getElementById("cover");
const savedEl = document.getElementById("saved");
const live = document.getElementById("live");

// Areas are rebuilt on every refresh, and screen readers skip live regions that arrive with text,
// so status messages go through this one region that is always in the page.
function announce(text) {
  live.textContent = "";
  requestAnimationFrame(() => (live.textContent = text));
}

let profile = {};
let settings = {};
let docs = [];
let sample = null; // { profile } (the profile to restore) while the sample applicant is loaded

const yesNo = [
  ["", "Not sure"],
  ["true", "Yes"],
  ["false", "No"],
];

const SECTIONS = [
  {
    title: "Your trip",
    fields: [
      { key: "destination", label: "Destination", type: "select", options: Object.entries(DESTINATIONS).map(([id, d]) => [id, d.name]) },
      {
        key: "tripPurpose",
        label: "Purpose",
        type: "select",
        options: [
          ["tourism", "Tourism"],
          ["business", "Business meeting"],
          ["conference", "Conference / event"],
          ["family_visit", "Visiting family or friends"],
          ["medical", "Medical"],
          ["other", "Other"],
        ],
      },
      { key: "tripStart", label: "Departure date", type: "date" },
      { key: "tripEnd", label: "Return date", type: "date" },
      { key: "sponsored", label: "Someone else is paying for the trip", type: "check" },
      { key: "familyInDestination", label: "Close family lives in the destination", type: "check" },
      { key: "travellingWithFamily", label: "Travelling together with my spouse or family", type: "check" },
      { key: "visitedDestinationBefore", label: "I've visited this country before and left on time", type: "check" },
    ],
  },
  {
    title: "About you",
    fields: [
      { key: "age", label: "Age", type: "number", min: 0 },
      {
        key: "maritalStatus",
        label: "Marital status",
        type: "select",
        options: [
          ["", "—"],
          ["single", "Single"],
          ["married", "Married"],
          ["divorced", "Divorced"],
          ["widowed", "Widowed"],
        ],
      },
      {
        key: "employment",
        label: "Employment",
        type: "select",
        options: [
          ["", "—"],
          ["salaried", "Salaried (private sector)"],
          ["government", "Government employee"],
          ["business_owner", "Business owner"],
          ["self_employed", "Self-employed / freelancer"],
          ["student", "Student"],
          ["retired", "Retired"],
          ["homemaker", "Homemaker"],
          ["unemployed", "Unemployed"],
        ],
      },
      { key: "yearsInJob", label: "Years in current job/business", type: "number", min: 0, step: 0.5 },
      { key: "childrenStayingHome", label: "Children staying in Pakistan", type: "check" },
      { key: "ownsProperty", label: "Own property in Pakistan", type: "check" },
    ],
  },
  {
    title: "Money",
    fields: [
      { key: "monthlyIncomePkr", label: "Monthly income (PKR)", type: "number", min: 0 },
      { key: "bankBalancePkr", label: "Current bank balance (PKR)", type: "number", min: 0 },
      { key: "taxFiler", label: "On FBR Active Taxpayer List", type: "bool" },
      { key: "pkrPerUsd", label: "PKR per USD", type: "number", min: 1, placeholder: "280" },
      { key: "largeRecentDeposit", label: "Large deposit in the last 3 months I can't fully document", type: "check" },
    ],
  },
  {
    title: "Travel history",
    fields: [
      { key: "strongVisasHeld", label: "Visas held: US, UK, Schengen, Canada, Australia, Japan, NZ", type: "number", min: 0 },
      { key: "otherCountriesVisited", label: "Other countries visited (e.g. UAE, Turkey, Malaysia)", type: "number", min: 0 },
      { key: "refusalsThisDestination", label: "Previous refusals for this destination", type: "number", min: 0 },
      { key: "refusalsOther", label: "Refusals for other countries", type: "number", min: 0 },
      { key: "overstayOrDeportation", label: "Ever overstayed a visa or been deported", type: "check" },
    ],
  },
];

let flashTimer;
function flashSaved() {
  announce("Saved");
  savedEl.style.opacity = 1;
  clearTimeout(flashTimer);
  flashTimer = setTimeout(() => (savedEl.style.opacity = 0), 1200);
}

async function setField(key, value) {
  if (value === "" || value === undefined) delete profile[key];
  else profile[key] = value;
  await saveProfile(profile);
  flashSaved();
  renderSide();
  refresh("suggest");
  // These change the destination's checklist, so the sleeves change too.
  if (["destination", "employment", "maritalStatus", "sponsored", "tripPurpose", "ownsProperty", "strongVisasHeld"].includes(key)) refresh("label", "docs");
}

function field(f) {
  const value = profile[f.key];
  if (f.type === "check") {
    return h(
      "label",
      { class: "check" },
      h("input", { type: "checkbox", checked: Boolean(value), onchange: (e) => setField(f.key, e.target.checked || undefined) }),
      h("span", {}, f.label),
    );
  }
  let input;
  if (f.type === "select" || f.type === "bool") {
    const options = f.type === "bool" ? yesNo : f.options;
    const current = value === undefined ? "" : String(value);
    input = h(
      "select",
      {
        onchange: (e) => {
          const v = e.target.value;
          setField(f.key, f.type === "bool" ? (v === "" ? undefined : v === "true") : v);
        },
      },
      options.map(([v, l]) => h("option", { value: v, selected: v === current }, l)),
    );
  } else {
    input = h("input", {
      type: f.type,
      value: value ?? "",
      min: f.min,
      step: f.step,
      placeholder: f.placeholder,
      onchange: (e) => setField(f.key, e.target.value === "" ? undefined : f.type === "number" ? Number(e.target.value) : e.target.value),
    });
  }
  return h("label", {}, h("span", {}, f.label), input);
}

const FIELD_LABELS = Object.fromEntries(SECTIONS.flatMap((s) => s.fields.map((f) => [f.key, f.label])));
const SOURCE_LABEL = {
  ai: "Read by Claude",
  content: "Recognised from content",
  filename: "Recognised from file name",
  folder: "Recognised from folder name",
  user: "Labelled by you",
};

// Each area re-renders independently so typing in the form never loses focus.
const areas = {};
function area(name, render) {
  const el = h("div", { class: "stack" });
  areas[name] = () => el.replaceChildren(...[render()].flat().filter(Boolean));
  areas[name]();
  return el;
}
const refresh = (...names) => names.forEach((n) => areas[n]?.());

function renderProfile() {
  return h(
    "section",
    { class: "card", id: "details" },
    h("div", { class: "section-head" }, h("h2", {}, "Your details"), h("span", { class: "muted small" }, "Filled in from your documents where possible")),
    h(
      "div",
      {},
      SECTIONS.map((s) => h("div", { class: "fieldset" }, h("h3", {}, s.title), h("div", { class: "grid" }, s.fields.map(field)))),
    ),
  );
}

// The version this tab wrote, so its own storage event does not rebuild the page a second time and drop focus.
let ownDocsVersion;
async function bumpDocs() {
  docs = await documents.list();
  ownDocsVersion = Date.now();
  await chrome.storage.local.set({ docsVersion: ownDocsVersion }); // lets open panels refresh
  refresh("label", "suggest", "docs");
  renderSide();
}

// ---------- Intake: drop a zip, a folder or loose files ----------

// queue: files the offline pass could not read, waiting for the user to confirm sending them to Claude.
const intake = { running: false, progress: null, result: null, queue: [], aiErrors: [] };

function progressText(p) {
  if (!p) return "";
  if (p.stage === "unpacking") return "Unpacking…";
  if (p.stage === "reading") return `Reading ${p.done + 1} of ${p.total}: ${p.current.split("/").pop()}`;
  if (p.stage === "ai") return `Claude is reading scans and photos: ${p.done} of ${p.total}`;
  if (p.stage === "saving") return "Saving…";
  return "";
}

async function runIntake(inputs, { demo = false } = {}) {
  // Own files stay out while the sample applicant is loaded.
  if (intake.running || !inputs.length || (sample && !demo)) return null;
  intake.running = true;
  intake.result = null;
  intake.queue = [];
  intake.aiErrors = [];
  intake.progress = { stage: "unpacking" };
  refresh("intake");
  announce("Adding documents…");
  try {
    intake.result = await processInputs(inputs, {
      demo,
      onProgress: (p) => {
        intake.progress = p;
        refresh("intake");
      },
    });
    if (settings.apiKey) intake.queue = intake.result.aiCandidates;
  } catch (err) {
    intake.result = { error: err?.message ?? String(err) };
  } finally {
    intake.running = false;
    await bumpDocs();
    refresh("intake");
    announce(intake.result.error ? `Something went wrong: ${intake.result.error}` : resultParts(intake.result).join(""));
  }
  return intake.result;
}

// Runs only from the "Send to Claude" button under the listed files.
async function sendQueue() {
  const stored = new Map((await documents.list()).map((d) => [d.id, d]));
  const queue = intake.queue.filter((d) => stored.has(d.id) && stored.get(d.id).classifiedBy !== "user");
  intake.queue = [];
  intake.running = true;
  refresh("intake");
  try {
    ({ aiErrors: intake.aiErrors } = await readWithClaude(queue, {
      apiKey: settings.apiKey,
      onProgress: (p) => {
        intake.progress = p;
        refresh("intake");
      },
    }));
  } catch (err) {
    intake.result = { error: describeApiError(err) };
  } finally {
    intake.running = false;
    await bumpDocs();
    refresh("intake");
    const failed = intake.aiErrors.length;
    announce(
      intake.result?.error
        ? `Something went wrong: ${intake.result.error}`
        : failed
          ? `Claude couldn't read ${failed} file(s)`
          : "Claude finished reading the files",
    );
  }
}

function renderQueue() {
  const n = intake.queue.length;
  if (!n || intake.running) return null;
  return h(
    "div",
    { class: "notice stack" },
    h(
      "p",
      {},
      h("strong", {}, `Send ${n} file${n === 1 ? "" : "s"} to Claude?`),
      " The extension could not read these well on its own. With your API key they go to Anthropic so Claude can sort them and read their dates and amounts. Only the file name is sent, not the folder. If you skip this, unsorted files stay under “Loose papers” for you to label.",
    ),
    h(
      "ul",
      { class: "small" },
      intake.queue.map((d) => h("li", {}, d.name)),
    ),
    h(
      "div",
      { class: "row" },
      h("button", { class: "primary", onclick: sendQueue }, `Send ${n} file${n === 1 ? "" : "s"} to Claude`),
      h(
        "button",
        {
          onclick: () => {
            intake.queue = [];
            refresh("intake");
          },
        },
        "Not now",
      ),
    ),
  );
}

// ---------- Demo mode: a fictional applicant through the real pipeline ----------

async function loadSample() {
  if (intake.running) return;
  // Another dashboard tab may have loaded it already.
  ({ sampleData: sample = null } = await chrome.storage.local.get("sampleData"));
  if (sample) {
    refresh("intake");
    return;
  }
  // The sample replaces the profile, so it never starts over real files. Check storage, not this tab's copy.
  if ((await documents.list()).length) {
    await bumpDocs();
    refresh("intake");
    return;
  }
  // Written before any file is added: it blocks uploads and AI at once, and a
  // half-finished load can still be cleared (sample files are tagged).
  sample = { profile: structuredClone(profile) };
  await chrome.storage.local.set({ sampleData: sample });
  refresh("intake");
  // Generated now, so the dates are current on any install and nothing is downloaded.
  const inputs = sampleInputs(new Date());
  // demo: the sample never goes to Claude, even when an API key is saved
  const r = await runIntake(inputs, { demo: true });
  if (!r || r.error) return;
  profile = { ...SAMPLE_PROFILE };
  for (const s of suggestProfile(docs, profile)) profile[s.key] = s.value;
  await saveProfile(profile);
  refresh("intake", "suggest", "profile", "label", "docs");
  renderSide();
}

async function clearSample() {
  for (const d of await documents.list()) if (d.sample) await documents.remove(d.id);
  profile = sample?.profile ?? {};
  await saveProfile(profile);
  await chrome.storage.local.remove("sampleData");
  sample = null;
  intake.result = null;
  await bumpDocs();
  refresh("intake", "profile");
}

function renderSample() {
  if (sample) {
    return h(
      "div",
      { class: "notice row spread" },
      h(
        "span",
        {},
        h("strong", {}, "Sample applicant loaded. "),
        "Every document and answer here is fictional and marked SAMPLE. Adding your own files and AI features are off until you clear it.",
      ),
      h("button", { disabled: intake.running, onclick: clearSample }, "Clear sample data"),
    );
  }
  if (docs.length) return null;
  return h(
    "p",
    { class: "muted small", style: { textAlign: "center" } },
    "Just looking? ",
    h("button", { class: "link", disabled: intake.running, onclick: loadSample }, "Try with a sample applicant"),
    " (fictional documents, read offline, nothing is sent anywhere)",
  );
}

// The result line: a head in bold, then the counts.
function resultParts(r) {
  return [
    `Added ${r.added.length} document${r.added.length === 1 ? "" : "s"}`,
    r.added.length ? ` · ${r.added.length - r.needsLabel.length} sorted automatically` : "",
    r.needsLabel.length ? ` · ${r.needsLabel.length} need${r.needsLabel.length === 1 ? "s" : ""} a quick label` : "",
    r.duplicates.length ? ` · ${r.duplicates.length} already uploaded` : "",
  ];
}

function renderIntake() {
  const fileInput = h("input", {
    type: "file",
    multiple: true,
    accept: "application/pdf,image/*,.zip,application/zip",
    hidden: true,
    onchange: (e) => {
      runIntake([...e.target.files].map((file) => ({ file, path: file.name })));
      e.target.value = "";
    },
  });
  const folderInput = h("input", {
    type: "file",
    multiple: true,
    webkitdirectory: true,
    hidden: true,
    onchange: (e) => {
      runIntake([...e.target.files].map((file) => ({ file, path: file.webkitRelativePath || file.name })));
      e.target.value = "";
    },
  });

  const drop = h(
    "div",
    {
      class: `pocket stack${intake.running ? " busy" : ""}`,
      ondragover: (e) => {
        e.preventDefault();
        drop.classList.add("over");
      },
      ondragleave: () => drop.classList.remove("over"),
      ondrop: async (e) => {
        e.preventDefault();
        drop.classList.remove("over");
        runIntake(await filesFromDataTransfer(e.dataTransfer));
      },
    },
    h("div", { class: "pocket-title" }, "Drop all your visa documents here"),
    h("p", { class: "muted" }, "A zip, a whole folder, or loose PDFs and photos. No need to rename or sort anything."),
    h(
      "div",
      { class: "row", style: { justifyContent: "center", flexWrap: "wrap" } },
      h("button", { class: "primary", disabled: intake.running || Boolean(sample), onclick: () => fileInput.click() }, "Choose files or a zip"),
      h("button", { disabled: intake.running || Boolean(sample), onclick: () => folderInput.click() }, "Choose a folder"),
    ),
    fileInput,
    folderInput,
  );

  const p = intake.progress;
  const pctDone = p && p.total ? p.done / p.total : p?.stage === "saving" ? 1 : 0.05;
  const r = intake.result;

  return h(
    "section",
    { class: "stack", "aria-label": "Add documents" },
    drop,
    renderSample(),
    renderQueue(),
    intake.running &&
      h(
        "div",
        { class: "stack" },
        h("div", { class: "meter tone-good" }, h("div", { style: { transform: `scaleX(${pctDone})` } })),
        h("p", { class: "small muted" }, progressText(p)),
      ),
    r?.error && h("p", { class: "notice error" }, `Something went wrong: ${r.error}`),
    r &&
      !r.error &&
      h(
        "div",
        { class: "stack small" },
        h("p", {}, ...resultParts(r).map((x, i) => (i === 0 ? h("strong", {}, x) : x))),
        intake.aiErrors.length > 0 &&
          h(
            "details",
            {},
            h("summary", {}, `Claude couldn't read ${intake.aiErrors.length} file(s)`),
            h(
              "ul",
              { class: "small" },
              intake.aiErrors.map((x) => h("li", {}, `${x.name}: ${x.message}`)),
            ),
          ),
        r.skipped.length > 0 &&
          h(
            "details",
            {},
            h("summary", {}, `${r.skipped.length} file(s) skipped`),
            h(
              "ul",
              { class: "small" },
              r.skipped.map((x) => h("li", {}, `${x.path.split("/").pop()}: ${x.reason}`)),
            ),
          ),
      ),
    !settings.apiKey &&
      h(
        "p",
        { class: "muted small" },
        "Without an API key, documents are sorted by file name and PDF text. Photos and scanned PDFs with unhelpful names will ask you for a label. ",
        h(
          "button",
          { class: "link", onclick: () => document.getElementById("settings")?.scrollIntoView({ behavior: "smooth" }) },
          "Add a key to have Claude read them →",
        ),
      ),
  );
}

// ---------- AI review: the panel asks, this top-level page confirms ----------
// The panel runs inside other websites' pages, so the consent to upload lives
// here, on the extension's own page (opened as options.html#review=<destination>).

const review = { destinationId: null, running: false, error: "", done: false };

function reviewDocs(a) {
  const relevant = new Set([...a.checklist.required, ...a.checklist.recommended].map((c) => c.type));
  return docs.filter((d) => [d.type, ...(d.covers ?? [])].some((t) => relevant.has(t)));
}

async function runReview() {
  const a = assess({ destinationId: review.destinationId, profile, documents: docs });
  review.running = true;
  review.error = "";
  refresh("review");
  try {
    const result = await reviewWithClaude({ apiKey: settings.apiKey, destinationId: review.destinationId, profile, documents: reviewDocs(a), assessment: a });
    await saveReview(review.destinationId, result);
    review.done = true;
  } catch (err) {
    review.error = describeApiError(err);
  } finally {
    review.running = false;
    refresh("review");
    announce(review.error || "Review saved. It now shows in the panel's AI review tab.");
  }
}

function closeReview() {
  review.destinationId = null;
  history.replaceState(null, "", location.pathname);
  refresh("review");
}

function renderReview() {
  if (!review.destinationId) return null;
  const dest = DESTINATIONS[review.destinationId];
  const a = assess({ destinationId: review.destinationId, profile, documents: docs });
  const list = reviewDocs(a);
  const blocked = sample
    ? "Sample data is loaded. Clear it before running an AI review."
    : !settings.apiKey
      ? "Add your Anthropic API key in Settings below first."
      : !list.length
        ? `No documents for ${dest.name} yet.`
        : "";
  return h(
    "section",
    { class: "card stack" },
    h("h2", {}, `Review with Claude: ${dest.name}`),
    review.done
      ? h("p", { class: "notice" }, "Review saved. It now shows in the panel's AI review tab. You can close this tab.")
      : h(
          "div",
          { class: "stack" },
          h(
            "p",
            {},
            "This sends your profile and the documents below (including passport scans) to Anthropic's API with your own key, for a one-off review. The result is kept only in this browser.",
          ),
          list.length > 0 &&
            h(
              "ul",
              { class: "small" },
              list.map((d) => h("li", {}, `${DOC_TYPES[d.type]?.label ?? d.type}: ${d.name}`)),
            ),
          blocked && h("p", { class: "notice error" }, blocked),
          h(
            "div",
            { class: "row" },
            h(
              "button",
              { class: "primary", disabled: Boolean(blocked) || review.running, onclick: runReview },
              review.running ? "Reviewing… this can take a minute" : `Send ${list.length} document${list.length === 1 ? "" : "s"} for review`,
            ),
            h("button", { disabled: review.running, onclick: closeReview }, "Cancel"),
          ),
        ),
    review.error && h("p", { class: "notice error" }, review.error),
  );
}

// ---------- Files that need a label ----------

const objectUrls = new Map();
function previewUrl(doc) {
  if (!objectUrls.has(doc.id)) objectUrls.set(doc.id, URL.createObjectURL(doc.blob));
  return objectUrls.get(doc.id);
}

// A file the user labelled or removed must not stay in the "Send to Claude?" list.
function unqueue(id) {
  intake.queue = intake.queue.filter((d) => d.id !== id);
}

// The row the user acted on is rebuilt, so focus moves to `focusAfter` (a selector) or the file.
function refocus(focusAfter) {
  if (!focusAfter) return;
  const el = document.querySelector(focusAfter) ?? document.getElementById("file");
  if (!el.matches("a, button, input, select")) el.tabIndex = -1;
  el.focus();
}

async function setType(doc, type, focusAfter) {
  await documents.update(doc.id, { type, classifiedBy: "user", confidence: 1 });
  unqueue(doc.id);
  await bumpDocs();
  refocus(focusAfter);
}

async function removeDoc(doc, focusAfter) {
  await documents.remove(doc.id);
  unqueue(doc.id);
  await bumpDocs();
  refocus(focusAfter);
}

function renderNeedsLabel() {
  const unsure = unsureDocs();
  if (!unsure.length) return null;
  const a = assess({ destinationId: fileDest(), profile, documents: docs });
  const missing = a.checklist.required.filter((c) => !c.have).map((c) => c.type);

  return h(
    "section",
    { class: "card stack", id: "loose" },
    h(
      "div",
      { class: "section-head" },
      h("h2", {}, `Loose papers (${unsure.length})`),
      h("span", { class: "muted small" }, "Say what each one is. One tap each."),
    ),
    h(
      "ul",
      { class: "list" },
      unsure.map((d, i) => {
        const next = unsure[i + 1] ?? unsure[i - 1];
        const after = next ? `[data-loose="${next.id}"] button` : "#file";
        const chips = [...new Set([d.type !== "unsorted" ? d.type : null, ...missing].filter(Boolean))].slice(0, 6);
        const isImage = d.mimeType.startsWith("image/");
        return h(
          "li",
          { class: "label-row", "data-loose": d.id },
          h(
            "a",
            { href: previewUrl(d), target: "_blank", rel: "noopener", class: "thumb", title: `Open ${d.name}` },
            isImage ? h("img", { src: previewUrl(d), alt: "" }) : h("span", { class: "thumb-type" }, "PDF"),
          ),
          h(
            "div",
            { class: "grow stack" },
            h("div", {}, h("strong", {}, d.name), d.path && d.path !== d.name && h("div", { class: "muted small" }, d.path)),
            h(
              "div",
              { class: "chips" },
              chips.map((t, i) =>
                h(
                  "button",
                  { class: i === 0 && d.type === t ? "chip guess" : "chip", onclick: () => setType(d, t, after) },
                  i === 0 && d.type === t ? `Yes, ${DOC_TYPES[t].label}` : DOC_TYPES[t].label,
                ),
              ),
              h(
                "select",
                { class: "chip-select", "aria-label": `Other type for ${d.name}`, onchange: (e) => e.target.value && setType(d, e.target.value, after) },
                h("option", { value: "" }, "Something else…"),
                Object.entries(DOC_TYPES).map(([v, x]) => h("option", { value: v }, x.label)),
              ),
              h("button", { class: "chip quiet", onclick: () => removeDoc(d, after) }, "Not needed"),
            ),
          ),
        );
      }),
    ),
  );
}

// ---------- Profile suggestions read from documents ----------

async function dismissed() {
  const { dismissedSuggestions = [] } = await chrome.storage.local.get("dismissedSuggestions");
  return new Set(dismissedSuggestions);
}
let dismissedSet = new Set();

function renderSuggestions() {
  const list = suggestProfile(docs, profile).filter((s) => !dismissedSet.has(`${s.key}=${s.value}`));
  if (!list.length) return null;
  const chosen = new Set(list.map((s) => s.key));
  const fmt = (key, v) =>
    v === true ? "Yes" : v === false ? "No" : key === "destination" ? (DESTINATIONS[v]?.name ?? v) : typeof v === "number" ? v.toLocaleString() : v;

  return h(
    "section",
    { class: "card stack" },
    h("h2", {}, "We read these from your documents"),
    h("p", { class: "muted small" }, "Untick anything that's wrong, then apply."),
    h(
      "ul",
      { class: "list" },
      list.map((s) =>
        h(
          "li",
          {},
          h(
            "label",
            { class: "check" },
            h("input", { type: "checkbox", checked: true, onchange: (e) => (e.target.checked ? chosen.add(s.key) : chosen.delete(s.key)) }),
            h(
              "span",
              { class: "grow" },
              h("strong", {}, `${FIELD_LABELS[s.key] ?? s.key}: `),
              s.display,
              h("div", { class: "muted small" }, s.reason, s.current !== undefined ? ` · currently “${fmt(s.key, s.current)}”` : ""),
            ),
          ),
        ),
      ),
    ),
    h(
      "div",
      { class: "row" },
      h(
        "button",
        {
          class: "primary",
          onclick: async () => {
            for (const s of list) if (chosen.has(s.key)) profile[s.key] = s.value;
            await saveProfile(profile);
            const rest = list.filter((s) => !chosen.has(s.key)).map((s) => `${s.key}=${s.value}`);
            if (rest.length) {
              dismissedSet = new Set([...dismissedSet, ...rest]);
              await chrome.storage.local.set({ dismissedSuggestions: [...dismissedSet] });
            }
            flashSaved();
            refresh("suggest", "profile", "label", "docs");
            renderSide();
          },
        },
        "Apply",
      ),
      h(
        "button",
        {
          onclick: async () => {
            dismissedSet = new Set([...dismissedSet, ...list.map((s) => `${s.key}=${s.value}`)]);
            await chrome.storage.local.set({ dismissedSuggestions: [...dismissedSet] });
            refresh("suggest");
          },
        },
        "Dismiss",
      ),
    ),
  );
}

// ---------- Sorted documents ----------

function facts(d) {
  const out = [];
  if (d.expiryDate) out.push(`Expires ${d.expiryDate}`);
  if (d.periodStart && d.periodEnd) out.push(`${d.periodStart} → ${d.periodEnd}`);
  if (d.monthsCovered) out.push(`${d.monthsCovered} months`);
  if (d.balance) out.push(`Balance ${d.currency ?? ""} ${d.balance.toLocaleString()}`.trim());
  if (d.monthlySalary) out.push(`Salary ${d.currency ?? ""} ${d.monthlySalary.toLocaleString()}`.trim());
  if (d.jobStartDate) out.push(`Joined ${d.jobStartDate}`);
  if (d.departureDate) out.push(`Departs ${d.departureDate}${d.returnDate ? `, returns ${d.returnDate}` : ""}`);
  if (d.visaCountry) out.push(`${d.visaCountry} visa`);
  if (d.holderName) out.push(d.holderName);
  if (d.issueDate && !d.periodEnd) out.push(`Issued ${d.issueDate}`);
  return out;
}

function docMeta(doc) {
  const fields = DOC_TYPES[doc.type]?.fields ?? [];
  const labels = { expiryDate: "Expiry date", issueDate: "Issue date", monthsCovered: "Months covered" };
  if (!fields.length) return null;
  return h(
    "details",
    { class: "doc-edit" },
    h("summary", { class: "small" }, "Correct details"),
    h(
      "div",
      { class: "doc-meta" },
      fields.map((k) =>
        h(
          "label",
          {},
          h("span", {}, labels[k]),
          h("input", {
            type: k === "monthsCovered" ? "number" : "date",
            min: k === "monthsCovered" ? 0 : undefined,
            value: doc[k] ?? "",
            onchange: async (e) => {
              await documents.update(doc.id, { [k]: k === "monthsCovered" ? Number(e.target.value) : e.target.value });
              flashSaved();
              bumpDocs();
            },
          }),
        ),
      ),
    ),
  );
}

// ---------- The file: one numbered sleeve per checklist item ----------

const fileDest = () => (DESTINATIONS[profile.destination] ? profile.destination : "schengen");
const shortLabel = (type) => (DOC_TYPES[type]?.label ?? type).replace(/\s*\(.*\)$/, "");
const pad = (n) => String(n).padStart(2, "0");

// Sleeves in checklist order: required, then recommended, then any other sorted papers.
function sleeves(a) {
  const listed = new Set([...a.checklist.required, ...a.checklist.recommended].map((c) => c.type));
  const other = Object.keys(DOC_TYPES)
    .filter((t) => t !== "unsorted" && !listed.has(t))
    .map((t) => ({ type: t, docs: docs.filter((d) => d.type === t) }))
    .filter((c) => c.docs.length);
  let n = 0;
  return [
    ["Required", a.checklist.required],
    ["Recommended", a.checklist.recommended],
    ["Other papers", other],
  ]
    .map(([kind, items]) => ({ kind, items: items.map((c) => ({ ...c, kind, no: ++n })) }))
    .filter((g) => g.items.length);
}

// A single file put into a sleeve takes that sleeve's type. Several files are sorted as usual.
async function fileInto(type, inputs) {
  const r = await runIntake(inputs);
  if (r?.added?.length === 1) await setType(r.added[0], type);
}

function emptySlot(c) {
  const input = h("input", {
    type: "file",
    accept: "application/pdf,image/*",
    hidden: true,
    onchange: (e) => {
      fileInto(
        c.type,
        [...e.target.files].map((file) => ({ file, path: file.name })),
      );
      e.target.value = "";
    },
  });
  const slot = h(
    "div",
    {
      class: "slot",
      ondragover: (e) => {
        e.preventDefault();
        slot.classList.add("over");
      },
      ondragleave: () => slot.classList.remove("over"),
      ondrop: async (e) => {
        e.preventDefault();
        slot.classList.remove("over");
        if (!sample) fileInto(c.type, await filesFromDataTransfer(e.dataTransfer));
      },
    },
    h("p", {}, DOC_TYPES[c.type]?.hint ?? ""),
    sample
      ? null
      : h(
          "div",
          { class: "row", style: { marginTop: "10px", flexWrap: "wrap" } },
          h("button", { disabled: intake.running, onclick: () => input.click() }, "Choose a file"),
          h("span", { class: "small" }, "or drop a photo or PDF here"),
        ),
    input,
  );
  return slot;
}

function paper(d, sleeveType, sleeveSel) {
  const url = previewUrl(d);
  const f = facts(d);
  const also = d.type === sleeveType ? (d.covers ?? []) : [d.type];
  return h(
    "div",
    { class: "paper" },
    h(
      "a",
      { href: url, target: "_blank", rel: "noopener", class: "thumb", title: `Open ${d.name}` },
      d.mimeType.startsWith("image/") ? h("img", { src: url, alt: "" }) : h("span", { class: "thumb-type" }, "PDF"),
    ),
    h(
      "div",
      {},
      h("div", { class: "paper-name" }, d.name),
      h(
        "div",
        { class: "muted small" },
        d.description ? `${d.description} · ` : "",
        also.length ? `Also filed as ${also.map(shortLabel).join(", ")} · ` : "",
        formatBytes(d.size),
      ),
      f.length > 0 &&
        h(
          "div",
          { class: "facts data" },
          f.map((x) => h("span", {}, x)),
        ),
      SOURCE_LABEL[d.classifiedBy] && h("div", { class: "muted small" }, SOURCE_LABEL[d.classifiedBy]),
      docMeta(d),
    ),
    h(
      "div",
      { class: "paper-actions" },
      h("a", { class: "btn", href: url, target: "_blank", rel: "noopener" }, "Open"),
      h("a", { class: "btn", href: url, download: d.name }, "Save"),
      h(
        "select",
        { "aria-label": `Change type of ${d.name}`, onchange: (e) => setType(d, e.target.value, sleeveSel) },
        Object.entries(DOC_TYPES).map(([v, x]) => h("option", { value: v, selected: v === d.type }, x.label)),
      ),
      h("button", { class: "quiet", "aria-label": `Delete ${d.name}`, onclick: () => removeDoc(d, sleeveSel) }, "Delete"),
    ),
  );
}

function sleeve(c) {
  const filed = c.docs.length > 0;
  return h(
    "li",
    { class: "sleeve", id: `sleeve-${c.no}` },
    h(
      "div",
      { class: "sleeve-head" },
      h("span", { class: "sleeve-no" }, pad(c.no)),
      h("h4", { class: "sleeve-title" }, DOC_TYPES[c.type]?.label ?? c.type),
      h("span", { class: `sleeve-kind row${filed ? " tone-good" : ""}` }, mark(filed ? "filed" : "empty"), filed ? "Filed" : "Empty"),
    ),
    filed ? c.docs.map((d) => paper(d, c.type, `#sleeve-${c.no}`)) : h("div", { style: { marginTop: "10px" } }, emptySlot(c)),
  );
}

function renderDocs() {
  const a = assess({ destinationId: fileDest(), profile, documents: docs });
  const groups = sleeves(a);
  const checklist = groups.filter((g) => g.kind !== "Other papers").flatMap((g) => g.items);
  const filed = checklist.filter((c) => c.docs.length).length;
  return h(
    "section",
    { id: "file", "aria-label": "Your file" },
    h(
      "div",
      { class: "section-head" },
      h("h2", {}, `Your file for ${a.destination.name}`),
      h("span", { class: "muted small" }, `${filed} of ${checklist.length} checklist papers filed`),
    ),
    groups.map((g) =>
      h(
        "div",
        {},
        h("h3", { class: "group-title" }, g.kind),
        h("ol", { class: "sleeves", start: g.items[0].no, style: { marginTop: "8px" } }, g.items.map(sleeve)),
      ),
    ),
  );
}

function renderSettings() {
  return h(
    "section",
    { class: "card stack", id: "settings" },
    h("h2", {}, "Settings"),
    h(
      "label",
      { class: "check" },
      h("input", {
        type: "checkbox",
        checked: settings.autoOpen !== false,
        onchange: async (e) => {
          await saveSettings({ autoOpen: e.target.checked });
          flashSaved();
        },
      }),
      h("span", {}, "Open the panel automatically on visa websites"),
    ),
    h(
      "label",
      {},
      h("span", {}, "Anthropic API key (optional: Claude reads scans and photos, and reviews your file)"),
      h("input", {
        type: "password",
        autocomplete: "off",
        placeholder: "sk-ant-…",
        value: settings.apiKey ?? "",
        onchange: async (e) => {
          await saveSettings({ apiKey: e.target.value.trim() });
          settings = await getSettings();
          flashSaved();
          refresh("intake");
        },
      }),
    ),
    h(
      "p",
      { class: "muted small" },
      "Stored only in this browser. With a key, files the extension can't read on its own are sent to Anthropic's API only after you confirm the list, and the full review runs only after you confirm it on this dashboard. Get a key at console.anthropic.com.",
    ),
    h(
      "div",
      { class: "row" },
      h(
        "button",
        {
          onclick: async () => {
            if (!confirm("Delete your profile, all uploaded documents, saved reviews and settings from this browser?")) return;
            await documents.clear();
            await chrome.storage.local.clear();
            location.reload();
          },
        },
        "Delete all my data",
      ),
    ),
  );
}

const unsureDocs = () => docs.filter((d) => d.classifiedBy !== "user" && (d.type === "unsorted" || (d.confidence ?? 1) < CONFIDENT));

// Index tabs down the right edge of the file, one per sleeve.
function renderIndex(a) {
  const tab = (href, label, { no, filed, gap } = {}) =>
    h(
      "li",
      { class: gap ? "gap" : "" },
      h(
        "a",
        { href, class: filed === false ? "is-empty" : "" },
        no && h("span", { class: "sleeve-no" }, no),
        h("span", { class: "label" }, label),
        filed !== undefined && mark(filed ? "filed" : "empty", filed ? "Filed" : "Empty"),
      ),
    );
  const loose = unsureDocs().length;
  return [
    h("h2", {}, "Index"),
    h(
      "ol",
      {},
      loose > 0 && tab("#loose", `Loose papers (${loose})`),
      sleeves(a).flatMap((g) => g.items.map((c) => tab(`#sleeve-${c.no}`, shortLabel(c.type), { no: pad(c.no), filed: c.docs.length > 0 }))),
      tab("#details", "Your details", { gap: true }),
      tab("#settings", "Settings"),
    ),
  ];
}

// The cover label: destination, readiness band and the fixes that matter most.
function renderSide() {
  const a = assess({ destinationId: fileDest(), profile, documents: docs });
  side.replaceChildren(...renderIndex(a).filter(Boolean));
  const destLine = h("p", { class: "cover-dest" }, "Visa file for ", h("strong", {}, a.destination.name));
  // Before anything is uploaded the rating is meaningless and only discouraging.
  if (!docs.length && Object.keys(profile).every((k) => ["destination", "tripPurpose"].includes(k))) {
    cover.replaceChildren(
      h(
        "div",
        {},
        destLine,
        h("div", { class: "band-label" }, "Not rated yet"),
        h("p", {}, "Your readiness appears here once you add your documents."),
        h("p", { class: "muted small", style: { marginTop: "6px" } }, "Most people just drop a zip of everything they have. It takes about a minute."),
      ),
      h(
        "div",
        { class: "cover-fixes" },
        h("h2", {}, "What this file needs"),
        h(
          "p",
          { class: "small" },
          `${a.checklist.required.length} required and ${a.checklist.recommended.length} recommended papers for ${a.destination.name}. Each one has a numbered sleeve below.`,
        ),
      ),
    );
    return;
  }
  const top = a.improvements.filter((i) => !i.minor).slice(0, 4);
  const warning = missingRequiredWarning(a);
  cover.replaceChildren(
    h(
      "div",
      {},
      destLine,
      h("div", { class: `band-label tone-${a.band.tone}` }, a.band.label),
      bandMeter(a),
      h(
        "div",
        { class: "stack", style: { marginTop: "16px" } },
        warning && h("p", { class: "notice error", role: "status" }, warning),
        nextStepLine(a),
        h(
          "div",
          { class: "cover-facts" },
          h("span", {}, `Required documents: ${a.checklist.required.filter((c) => c.have).length} of ${a.checklist.required.length}`),
          h("span", {}, `Confidence: ${a.confidence}`),
        ),
      ),
    ),
    h(
      "div",
      { class: "cover-fixes" },
      h("h2", {}, "Fix first"),
      top.length
        ? h(
            "ul",
            { class: "list" },
            top.map((i) => h("li", { class: "fix-row" }, impactChip(-i.weight), h("span", { class: "grow" }, i.fix ?? i.label))),
          )
        : h("p", { class: "small muted" }, "Nothing obvious left to fix. Check that names and dates match on every paper."),
      h(
        "p",
        { class: "disclaimer" },
        a.destination.baseFact,
        " ",
        a.destination.baseUrl && h("a", { href: a.destination.baseUrl, target: "_blank", rel: "noopener" }, a.destination.baseUrlLabel ?? "Source"),
      ),
      h("p", { class: "disclaimer" }, "A readiness check based on common refusal reasons. It does not predict the decision and is not legal advice."),
    ),
  );
}

async function init() {
  [profile, settings, docs] = await Promise.all([getProfile(), getSettings(), documents.list()]);
  ({ sampleData: sample = null } = await chrome.storage.local.get("sampleData"));
  if (!profile.destination) profile.destination = "schengen";
  if (!profile.tripPurpose) profile.tripPurpose = "tourism";
  await saveProfile(profile);
  dismissedSet = await dismissed();
  const fromPanel = new URLSearchParams(location.hash.slice(1)).get("review");
  if (DESTINATIONS[fromPanel]) review.destinationId = fromPanel;
  main.replaceChildren(
    area("review", renderReview),
    area("intake", renderIntake),
    area("label", renderNeedsLabel),
    area("suggest", renderSuggestions),
    area("docs", renderDocs),
    area("profile", renderProfile),
    renderSettings(),
  );
  renderSide();
  if (review.destinationId) scrollTo(0, 0);
}

// Keeps several dashboard tabs in step (sample mode, documents, a new review).
chrome.storage.onChanged.addListener(async (changes) => {
  if (changes.sampleData) sample = changes.sampleData.newValue ?? null;
  if (changes.settings) settings = await getSettings();
  const otherTab = changes.docsVersion && changes.docsVersion.newValue !== ownDocsVersion;
  if (otherTab) docs = await documents.list();
  if (changes.sampleData || otherTab || changes.settings) {
    refresh("review", "intake", "label", "docs");
    renderSide();
  }
});

init();
