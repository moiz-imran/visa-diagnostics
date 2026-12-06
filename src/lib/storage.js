// Local-only storage. Documents (files) live in IndexedDB on the extension's
// origin; the profile and settings live in chrome.storage.local. Nothing is
// uploaded unless the user confirms an AI review or an AI intake on the dashboard.

import { BANDS } from "./scoring.js";

const DB_NAME = "visa-diagnostics";
const STORE = "documents";

function openDb() {
  return new Promise((resolve, reject) => {
    const req = indexedDB.open(DB_NAME, 1);
    req.onupgradeneeded = () => req.result.createObjectStore(STORE, { keyPath: "id" });
    req.onsuccess = () => resolve(req.result);
    req.onerror = () => reject(req.error);
  });
}

async function tx(mode, fn) {
  const db = await openDb();
  return new Promise((resolve, reject) => {
    const t = db.transaction(STORE, mode);
    const result = fn(t.objectStore(STORE));
    t.oncomplete = () => resolve(result?.result ?? result);
    t.onerror = () => reject(t.error);
  });
}

export const documents = {
  async list() {
    const all = await tx("readonly", (s) => s.getAll());
    return all.sort((a, b) => a.addedAt - b.addedAt);
  },
  async add({ type, file, meta = {} }) {
    const doc = {
      id: crypto.randomUUID(),
      type,
      name: file.name,
      mimeType: file.type || "application/octet-stream",
      size: file.size,
      blob: file,
      addedAt: Date.now(),
      ...meta,
    };
    await tx("readwrite", (s) => s.put(doc));
    return doc;
  },
  async update(id, patch) {
    const all = await this.list();
    const doc = all.find((d) => d.id === id);
    if (!doc) return;
    await tx("readwrite", (s) => s.put({ ...doc, ...patch }));
  },
  async remove(id) {
    await tx("readwrite", (s) => s.delete(id));
  },
  async clear() {
    await tx("readwrite", (s) => s.clear());
  },
};

export async function getProfile() {
  const { profile } = await chrome.storage.local.get("profile");
  return profile ?? {};
}

export async function saveProfile(profile) {
  await chrome.storage.local.set({ profile });
}

export async function getSettings() {
  const { settings } = await chrome.storage.local.get("settings");
  return { autoOpen: true, apiKey: "", ...settings };
}

export async function saveSettings(patch) {
  const current = await getSettings();
  await chrome.storage.local.set({ settings: { ...current, ...patch } });
}

// A saved review is shown only if it matches the current schema. Reviews
// from older versions (an approval estimate or a 0-100 score) are hidden.
export function isCurrentReview(r) {
  return (
    Boolean(r) &&
    typeof r === "object" &&
    BANDS.some((b) => b.id === r.readiness) &&
    typeof r.summary === "string" &&
    !("estimated_approval_percent" in r) &&
    !("approval_estimate" in r)
  );
}

export async function getLastReview(destinationId) {
  const { reviews } = await chrome.storage.local.get("reviews");
  return reviews?.[destinationId] ?? null;
}

export async function saveReview(destinationId, review) {
  const { reviews = {} } = await chrome.storage.local.get("reviews");
  reviews[destinationId] = review;
  await chrome.storage.local.set({ reviews });
}

// Demo mode: set while the sample applicant is loaded (or half loaded).
// Every code path that sends data to Anthropic or adds real files checks it.
export async function demoActive() {
  const { sampleData } = await chrome.storage.local.get("sampleData");
  return Boolean(sampleData);
}

export async function assertNotDemo() {
  if (await demoActive()) throw new Error("Sample data is loaded. Clear the sample data on the dashboard first.");
}
