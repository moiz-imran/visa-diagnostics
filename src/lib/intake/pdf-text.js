// Read the text layer of a PDF with pdf.js. Scanned PDFs have no text layer
// and come back (nearly) empty, which tells the pipeline to ask Claude.

import { getDocument, GlobalWorkerOptions } from "pdfjs-dist/legacy/build/pdf.mjs"; // legacy: polyfills newer JS (Math.sumPrecise, toHex). Not Promise.withResolvers, hence Chrome 119

GlobalWorkerOptions.workerSrc = chrome.runtime.getURL("pdf.worker.min.mjs");

const MAX_PAGES = 6;

export async function pdfText(blob) {
  const task = getDocument({ data: new Uint8Array(await blob.arrayBuffer()) });
  const pdf = await task.promise;
  try {
    const lines = [];
    for (let i = 1; i <= Math.min(pdf.numPages, MAX_PAGES); i++) {
      const page = await pdf.getPage(i);
      const content = await page.getTextContent();
      let line = "";
      for (const item of content.items) {
        line += item.str + (item.hasEOL ? "\n" : " ");
      }
      lines.push(line);
    }
    return { text: lines.join("\n"), pages: pdf.numPages };
  } finally {
    await task.destroy();
  }
}
