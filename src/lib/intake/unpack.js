// Turn whatever the user dropped (zips, folders, loose files) into a flat list
// of document files, skipping system junk and guarding against zip bombs.

import { unzipSync } from "fflate";

const MIME = {
  pdf: "application/pdf",
  jpg: "image/jpeg",
  jpeg: "image/jpeg",
  png: "image/png",
  webp: "image/webp",
  gif: "image/gif",
  heic: "image/heic",
  heif: "image/heif",
};

export const LIMITS = {
  maxFiles: 300,
  maxFileBytes: 40 * 1024 * 1024,
  maxTotalBytes: 400 * 1024 * 1024,
  maxZipDepth: 3,
  maxZipEntries: 1000, // across all archives in one drop, nested ones included
};

const ext = (name) => (name.match(/\.([a-z0-9]+)$/i)?.[1] ?? "").toLowerCase();

export function isJunk(path) {
  const parts = path.split("/");
  const name = parts.at(-1);
  return !name || parts.some((p) => p === "__MACOSX" || p.startsWith(".")) || name === "Thumbs.db" || name === "desktop.ini" || name.startsWith("~$");
}

export function mimeFor(name, fallback = "") {
  return MIME[ext(name)] ?? fallback;
}

const isZip = (name, type) => ext(name) === "zip" || /zip/.test(type ?? "");

/**
 * @param {{file: File, path?: string}[]} inputs
 * @returns {Promise<{files: {file: File, path: string}[], skipped: {path: string, reason: string}[]}>}
 */
export async function unpack(inputs) {
  const files = [];
  const skipped = [];
  let total = 0; // bytes of accepted files
  // Shared by every archive in this drop, so nesting can't reset the limits.
  let expanded = 0; // bytes inflated so far
  let entries = 0; // archive entries accepted so far
  let entryLimitHit = false;

  async function visit(file, path, depth) {
    if (isJunk(path)) return;
    if (isZip(file.name, file.type)) {
      if (depth >= LIMITS.maxZipDepth) return skipped.push({ path, reason: "Zip nested too deeply" });
      // Checked before reading the archive into memory.
      if (file.size > LIMITS.maxTotalBytes - expanded) return skipped.push({ path, reason: "Upload size limit reached" });
      let unzipped;
      try {
        unzipped = unzipSync(new Uint8Array(await file.arrayBuffer()), {
          // Decide from the central directory before inflating anything.
          filter: (f) => {
            if (f.name.endsWith("/") || isJunk(f.name)) return false;
            if (entries >= LIMITS.maxZipEntries) {
              if (!entryLimitHit) skipped.push({ path, reason: "Too many files in one go" });
              entryLimitHit = true;
              return false;
            }
            if (f.originalSize > LIMITS.maxFileBytes) {
              skipped.push({ path: `${path}/${f.name}`, reason: "File too large" });
              return false;
            }
            if (f.originalSize > LIMITS.maxTotalBytes - expanded) {
              skipped.push({ path: `${path}/${f.name}`, reason: "Upload size limit reached" });
              return false;
            }
            entries++;
            expanded += f.originalSize;
            return true;
          },
        });
      } catch {
        return skipped.push({ path, reason: "Could not open this zip (it may be encrypted or damaged)" });
      }
      const prefix = path.replace(/\.zip$/i, "");
      for (const [name, data] of Object.entries(unzipped)) {
        const base = name.split("/").pop();
        await visit(new File([data], base, { type: mimeFor(base) }), `${prefix}/${name}`, depth + 1);
      }
      return;
    }

    const type = mimeFor(file.name, file.type);
    if (!type.startsWith("image/") && type !== "application/pdf") {
      return skipped.push({ path, reason: ext(file.name) === "docx" || ext(file.name) === "doc" ? "Word file: save it as PDF first" : "Not a PDF or image" });
    }
    if (file.size > LIMITS.maxFileBytes) return skipped.push({ path, reason: "File too large" });
    if (files.length >= LIMITS.maxFiles) return skipped.push({ path, reason: "Too many files in one go" });
    if (total + file.size > LIMITS.maxTotalBytes) return skipped.push({ path, reason: "Upload size limit reached" });
    total += file.size;
    files.push({ file: type === file.type ? file : new File([file], file.name, { type }), path });
  }

  for (const { file, path } of inputs) await visit(file, path || file.webkitRelativePath || file.name, 0);
  return { files, skipped };
}

// Drag-and-drop of folders: walk FileSystemEntry trees (browser only).
export async function filesFromDataTransfer(dataTransfer) {
  const items = [...(dataTransfer.items ?? [])].map((i) => i.webkitGetAsEntry?.()).filter(Boolean);
  if (!items.length) return [...dataTransfer.files].map((file) => ({ file, path: file.name }));
  const out = [];
  async function walk(entry, prefix) {
    const path = prefix ? `${prefix}/${entry.name}` : entry.name;
    if (entry.isFile) {
      out.push({ file: await new Promise((res, rej) => entry.file(res, rej)), path });
    } else if (entry.isDirectory) {
      const reader = entry.createReader();
      // readEntries returns results in batches until it returns an empty array.
      for (;;) {
        const batch = await new Promise((res, rej) => reader.readEntries(res, rej));
        if (!batch.length) break;
        for (const child of batch) await walk(child, path);
      }
    }
  }
  for (const entry of items) await walk(entry, "");
  return out;
}
