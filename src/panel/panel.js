import { DESTINATIONS, DOC_TYPES } from "../lib/destinations.js";
import { assess, BANDS, missingRequiredWarning } from "../lib/scoring.js";
import { bandMeter, nextStepLine, impactChip, mark } from "../lib/readiness-ui.js";
import { documents, getProfile, getSettings, getLastReview, demoActive, isCurrentReview } from "../lib/storage.js";
import { h, formatBytes } from "../lib/dom.js";

const params = new URLSearchParams(location.search);
const embedded = params.has("embedded");
const app = document.getElementById("app");

const state = {
  destinationId: null,
  tab: "documents",
  profile: {},
  docs: [],
  hasKey: false, // only whether a key is saved: this frame can be embedded by any site
  review: null,
  legacyReview: false, // a saved review from an older version, hidden
  demo: false,
};

const objectUrls = [];
function urlFor(doc) {
  const url = URL.createObjectURL(doc.blob);
  objectUrls.push(url);
  return url;
}

async function load() {
  let settings;
  [state.profile, state.docs, settings] = await Promise.all([getProfile(), documents.list(), getSettings()]);
  state.hasKey = Boolean(settings.apiKey);
  const fromSite = params.get("dest");
  state.destinationId = DESTINATIONS[fromSite] ? fromSite : DESTINATIONS[state.profile.destination] ? state.profile.destination : "schengen";
  await loadReview();
  render();
}

// Sample mode hides real reviews. Old-schema reviews are hidden with a rerun offer.
async function loadReview() {
  state.demo = await demoActive();
  const saved = state.demo ? null : await getLastReview(state.destinationId);
  state.review = isCurrentReview(saved) ? saved : null;
  state.legacyReview = Boolean(saved) && !state.review;
}

function openDashboard() {
  chrome.runtime.sendMessage({ type: "vd:open-dashboard" });
}

function header() {
  return h(
    "div",
    { class: "row spread" },
    h("div", { class: "row" }, h("img", { src: "icons/icon48.png", width: 22, height: 22, alt: "" }), h("h1", { class: "brand" }, "Visa Diagnostics")),
    h(
      "div",
      { class: "row" },
      h("button", { class: "icon", title: "Open dashboard", onclick: openDashboard }, "Dashboard"),
      embedded &&
        h(
          "button",
          { class: "icon", title: "Close panel", "aria-label": "Close panel", onclick: () => chrome.runtime.sendMessage({ type: "vd:close-panel" }) },
          mark("close"),
        ),
    ),
  );
}

function destinationPicker() {
  const select = h(
    "select",
    {
      "aria-label": "Destination",
      onchange: async (e) => {
        state.destinationId = e.target.value;
        await loadReview();
        render();
      },
    },
    Object.entries(DESTINATIONS).map(([id, d]) => h("option", { value: id, selected: id === state.destinationId }, d.name)),
  );
  const detected = params.get("dest");
  return h("label", {}, h("span", {}, detected && DESTINATIONS[detected] ? "Detected from this website" : "Destination"), select);
}

function scoreCard(a) {
  const reqHave = a.checklist.required.filter((c) => c.have).length;
  const warning = missingRequiredWarning(a);
  return h(
    "section",
    { class: "card cover stack", "aria-label": "Readiness" },
    destinationPicker(),
    h("div", { class: `band-label tone-${a.band.tone}` }, a.band.label),
    bandMeter(a),
    warning && h("p", { class: "notice error", role: "status" }, warning),
    nextStepLine(a),
    h(
      "div",
      { class: "cover-facts" },
      h("span", {}, `Required documents: ${reqHave} of ${a.checklist.required.length}`),
      h("span", {}, `Confidence: ${a.confidence}`),
    ),
    a.destination.note && h("p", { class: "notice" }, a.destination.note),
  );
}

// render() rebuilds the tabs, so focus goes back to the chosen one.
function select(id) {
  state.tab = id;
  render();
  document.getElementById(`tab-${id}`)?.focus();
}

function tabs() {
  const items = [
    ["documents", "Documents"],
    ["why", "Why"],
    ["improve", "Improve"],
    ["ai", "AI review"],
  ];
  return h(
    "div",
    {
      class: "tabs",
      role: "tablist",
      "aria-label": "Readiness details",
      // Arrow keys, Home and End move between tabs, as screen readers announce them as tabs.
      onkeydown: (e) => {
        const i = items.findIndex(([id]) => id === state.tab);
        const to = { ArrowRight: i + 1, ArrowLeft: i - 1, Home: 0, End: items.length - 1 }[e.key];
        if (to === undefined) return;
        e.preventDefault();
        select(items[(to + items.length) % items.length][0]);
      },
    },
    items.map(([id, label]) =>
      h(
        "button",
        {
          id: `tab-${id}`,
          role: "tab",
          "aria-selected": String(state.tab === id),
          "aria-controls": "tab-panel",
          tabindex: state.tab === id ? "0" : "-1",
          onclick: () => select(id),
        },
        label,
      ),
    ),
  );
}

function docRow(item, no) {
  const t = DOC_TYPES[item.type];
  return h(
    "li",
    { class: "p-sleeve" },
    h("span", { class: "sleeve-no" }, String(no).padStart(2, "0")),
    mark(item.have ? "filed" : "empty", item.have ? "Uploaded" : "Missing"),
    h("div", {}, h("div", {}, t?.label ?? item.type), !item.have && h("div", { class: "muted small" }, t?.hint ?? "")),
    item.docs.map((d) => {
      const url = urlFor(d);
      return h(
        "div",
        { class: "p-file" },
        h("span", { class: "name", title: d.name }, d.name),
        h("span", { class: "muted data" }, formatBytes(d.size)),
        h("a", { class: "btn", href: url, target: "_blank", rel: "noopener" }, "Open"),
        h("a", { class: "btn", href: url, download: d.name }, "Save"),
      );
    }),
  );
}

function documentsTab(a) {
  const { required, recommended } = a.checklist;
  const missing = required.filter((c) => !c.have).length;
  return [
    h(
      "div",
      { class: "part" },
      h("div", { class: "row spread" }, h("h3", {}, "Required"), missing > 0 && h("button", { class: "link", onclick: openDashboard }, "Upload missing →")),
      h(
        "ul",
        { class: "list" },
        required.map((c, i) => docRow(c, i + 1)),
      ),
    ),
    recommended.length > 0 &&
      h(
        "div",
        { class: "part" },
        h("h3", {}, "Recommended"),
        h(
          "ul",
          { class: "list" },
          recommended.map((c, i) => docRow(c, required.length + i + 1)),
        ),
      ),
    h("p", { class: "part muted small" }, "Use Save to download a file, then attach it in the website's upload field."),
  ];
}

const QUALITY = {
  official: ["Official statistics", "good"],
  reported: ["Official data, via reports", "ok"],
  proxy: ["No Pakistan figure: broader rate used", "warn"],
  agency: ["Agency reports only, no official data", "bad"],
  none: ["No official data", "bad"],
};

function baselineNote(a) {
  const d = a.destination;
  const [label, tone] = QUALITY[d.baseQuality] ?? QUALITY.none;
  return h(
    "div",
    { class: "stack small" },
    h("p", { class: "muted" }, "Data quality: ", h("strong", { class: `tone-${tone}` }, label)),
    h("p", {}, h("strong", {}, d.baseFact)),
    h(
      "p",
      { class: "muted" },
      `Source: ${d.baseSource.split(":")[0]} (${d.baseAsOf}). `,
      d.baseUrl && h("a", { href: d.baseUrl, target: "_blank", rel: "noopener" }, d.baseUrlLabel ?? "Open source"),
    ),
    d.baseNote && h("p", { class: "muted" }, d.baseNote),
    h("p", { class: "muted" }, "That is the starting point. The factors below move your readiness up or down from there."),
  );
}

function whyTab(a) {
  const shown = a.factors;
  return h(
    "div",
    { class: "stack" },
    baselineNote(a),
    shown.length === 0
      ? h("p", { class: "muted" }, "Fill in your profile in the dashboard to see what drives your readiness.")
      : h(
          "ul",
          { class: "list" },
          shown.map((f) =>
            h(
              "li",
              { class: "factor" },
              impactChip(f.weight),
              h("div", { class: "grow" }, h("div", {}, f.label), f.detail && h("div", { class: "muted small" }, f.detail)),
            ),
          ),
        ),
  );
}

function improveTab(a) {
  const items = a.improvements;
  if (!items.length) return h("p", { class: "empty muted" }, "Nothing obvious left to fix. Double-check every document for consistent names and dates.");
  return h(
    "div",
    {},
    h(
      "ul",
      { class: "list" },
      items.map((i) =>
        h(
          "li",
          { class: "factor" },
          impactChip(-i.weight),
          h("div", { class: "grow" }, h("div", {}, i.fix ?? i.label), h("div", { class: "muted small" }, i.label)),
        ),
      ),
    ),
  );
}

// isCurrentReview has already checked that readiness is a band id.
const reviewBand = (r) => BANDS.find((b) => b.id === r.readiness);

// The upload consent lives on the dashboard (a top-level extension page),
// never inside this frame, which other websites' pages contain.
function openReview() {
  chrome.runtime.sendMessage({ type: "vd:open-review", destinationId: state.destinationId });
}

function bulletList(title, items, tone) {
  if (!items?.length) return null;
  return h(
    "div",
    {},
    h("h3", {}, title),
    h(
      "ul",
      { class: "list" },
      items.map((t) => h("li", { class: tone ? `tone-${tone}` : "" }, t)),
    ),
  );
}

function aiTab() {
  const r = state.review;
  const { hasKey } = state;
  return h(
    "div",
    {},
    h(
      "div",
      { class: "part stack" },
      h(
        "p",
        { class: "small" },
        "Claude reads your actual documents and checks them against each other the way a visa officer would: names, dates, salary vs bank credits, leave vs trip dates, unexplained deposits.",
      ),
      state.demo
        ? h("p", { class: "notice" }, "AI review is off while the sample applicant is loaded. Clear the sample data on the dashboard to use it.")
        : hasKey
          ? h(
              "button",
              { class: "primary", disabled: state.docs.length === 0, onclick: openReview },
              r || state.legacyReview ? "Run review again" : "Review my documents with Claude",
            )
          : h(
              "p",
              { class: "notice" },
              "Add your Anthropic API key in ",
              h("button", { class: "link", onclick: openDashboard }, "Dashboard → Settings"),
              " to enable AI review.",
            ),
      hasKey && !state.demo && h("p", { class: "muted small" }, "Opens the dashboard, where you see the files that will be sent and confirm."),
      state.legacyReview &&
        !state.demo &&
        h("p", { class: "notice" }, "Your saved review is from an older version of the extension and is hidden. Run the review again to get a current one."),
    ),
    r &&
      h(
        "div",
        { class: "part stack" },
        h(
          "div",
          { class: "row spread" },
          h(
            "div",
            {},
            h("div", { class: "muted small" }, "Claude's assessment"),
            h("div", { class: `band-label tone-${reviewBand(r).tone}` }, reviewBand(r).label),
          ),
          h("div", { class: "muted small", style: { textAlign: "right" } }, new Date(r.reviewedAt).toLocaleString()),
        ),
        r.readiness_reason && h("p", { class: "small" }, r.readiness_reason),
        h("p", {}, r.summary),
        bulletList("Red flags", r.red_flags, "bad"),
        bulletList("Inconsistencies", r.inconsistencies, "warn"),
        bulletList("Strengths", r.strengths, "good"),
        bulletList("Next steps", r.next_steps),
        r.document_findings?.length > 0 &&
          h(
            "div",
            {},
            h("h3", {}, "Per document"),
            h(
              "ul",
              { class: "list" },
              r.document_findings.map((d) => {
                const tone = { ok: "good", concern: "warn", problem: "bad", unreadable: "ok" }[d.status] ?? "ok";
                return h(
                  "li",
                  {},
                  h("div", { class: "row" }, h("span", { class: `pill tone-${tone}` }, d.status), h("strong", {}, d.document)),
                  h("div", { class: "muted small" }, d.notes),
                );
              }),
            ),
          ),
        r.skipped?.length > 0 && h("p", { class: "muted small" }, `Not sent: ${r.skipped.join(", ")}`),
      ),
  );
}

function render() {
  while (objectUrls.length) URL.revokeObjectURL(objectUrls.pop());
  const a = assess({ destinationId: state.destinationId, profile: state.profile, documents: state.docs });
  const profileEmpty = Object.keys(state.profile).filter((k) => !["destination", "tripPurpose"].includes(k)).length === 0;
  const unsorted = state.docs.filter((d) => d.type === "unsorted").length;
  const body = { documents: documentsTab, why: whyTab, improve: improveTab, ai: aiTab }[state.tab](a);

  const children = [
    header(),
    state.docs.length === 0
      ? h(
          "div",
          { class: "notice" },
          "Drop your documents (a zip or folder is fine) in the dashboard and they'll be sorted for you. ",
          h("button", { class: "link", onclick: openDashboard }, "Add documents →"),
        )
      : profileEmpty &&
        h(
          "div",
          { class: "notice" },
          "Your profile is empty, so this rating only reflects your documents. ",
          h("button", { class: "link", onclick: openDashboard }, "Check your details →"),
        ),
    unsorted > 0 &&
      h(
        "div",
        { class: "notice" },
        `${unsorted} file${unsorted === 1 ? "" : "s"} need${unsorted === 1 ? "s" : ""} a quick label before they count. `,
        h("button", { class: "link", onclick: openDashboard }, "Label them →"),
      ),
    scoreCard(a),
    tabs(),
    h("div", { class: "card tab-body", role: "tabpanel", id: "tab-panel", "aria-labelledby": `tab-${state.tab}`, tabindex: "0" }, body),
    h(
      "p",
      { class: "disclaimer" },
      "A readiness check to help you prepare. It does not predict the decision and is not legal advice. Embassies decide each case individually.",
    ),
  ];
  app.replaceChildren(...children.filter(Boolean));
}

chrome.storage.onChanged.addListener(async (changes) => {
  if (changes.profile) state.profile = changes.profile.newValue ?? {};
  if (changes.settings) state.hasKey = Boolean((await getSettings()).apiKey);
  if (changes.docsVersion) state.docs = await documents.list();
  if (changes.reviews || changes.sampleData) await loadReview();
  render();
});

load();
