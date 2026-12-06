// Helpers for sending files to the Claude API from the browser.

const API_IMAGE_TYPES = new Set(["image/jpeg", "image/png", "image/gif", "image/webp"]);
const MAX_IMAGE_BYTES = 3.5 * 1024 * 1024; // API limit is 5 MB per image after decoding
const MAX_IMAGE_EDGE = 2000;

export function toBase64(buffer) {
  const bytes = new Uint8Array(buffer);
  let binary = "";
  const chunk = 0x8000;
  for (let i = 0; i < bytes.length; i += chunk) binary += String.fromCharCode(...bytes.subarray(i, i + chunk));
  return btoa(binary);
}

export async function sha256(blob) {
  const digest = await crypto.subtle.digest("SHA-256", await blob.arrayBuffer());
  return [...new Uint8Array(digest)].map((b) => b.toString(16).padStart(2, "0")).join("");
}

// Phone photos are often 4000px+ and 5-10 MB; re-encode them as a 2000px JPEG.
// Returns null if the browser can't decode the image (e.g. HEIC).
export async function imageForApi(blob, mimeType) {
  let bitmap;
  try {
    bitmap = await createImageBitmap(blob);
  } catch {
    return null;
  }
  const fits = API_IMAGE_TYPES.has(mimeType) && blob.size <= MAX_IMAGE_BYTES && Math.max(bitmap.width, bitmap.height) <= MAX_IMAGE_EDGE;
  if (fits) {
    bitmap.close();
    return { mediaType: mimeType, data: toBase64(await blob.arrayBuffer()) };
  }
  const scale = Math.min(1, MAX_IMAGE_EDGE / Math.max(bitmap.width, bitmap.height));
  const canvas = new OffscreenCanvas(Math.round(bitmap.width * scale), Math.round(bitmap.height * scale));
  canvas.getContext("2d").drawImage(bitmap, 0, 0, canvas.width, canvas.height);
  bitmap.close();
  const out = await canvas.convertToBlob({ type: "image/jpeg", quality: 0.85 });
  return { mediaType: "image/jpeg", data: toBase64(await out.arrayBuffer()) };
}

// A content block for one stored document, or null if it can't be sent.
export async function contentBlockFor(doc, title) {
  if (doc.mimeType === "application/pdf") {
    return { type: "document", source: { type: "base64", media_type: "application/pdf", data: toBase64(await doc.blob.arrayBuffer()) }, title };
  }
  if (doc.mimeType.startsWith("image/")) {
    const img = await imageForApi(doc.blob, doc.mimeType);
    return img && { type: "image", source: { type: "base64", media_type: img.mediaType, data: img.data } };
  }
  return null;
}
