// Shared display pieces for the readiness estimate. Users see bands and
// impact levels; the underlying numbers are only used for ordering.
import { BANDS, impactLevel } from "./scoring.js";
import { h } from "./dom.js";

const SVG = "http://www.w3.org/2000/svg";
const PATHS = {
  filed: "M3.5 8.5l3 3 6-7",
  empty: "M2.5 2.5h11v11h-11z",
  up: "M8 13V3M4 7l4-4 4 4",
  down: "M8 3v10M4 9l4 4 4-4",
  close: "M4 4l8 8M12 4l-8 8",
};

// Drawn 16px marks in one stroke weight. Decorative unless a label is given.
export function mark(name, label) {
  const svg = document.createElementNS(SVG, "svg");
  svg.setAttribute("viewBox", "0 0 16 16");
  svg.setAttribute("class", `mark mark-${name}`);
  if (label) {
    svg.setAttribute("role", "img");
    svg.setAttribute("aria-label", label);
  } else svg.setAttribute("aria-hidden", "true");
  const path = document.createElementNS(SVG, "path");
  path.setAttribute("d", PATHS[name]);
  if (name === "empty") path.setAttribute("stroke-dasharray", "2 2");
  svg.append(path);
  return svg;
}

// Four printed steps on one rule; the current band is marked and set in bold.
export function bandMeter(a) {
  const idx = BANDS.indexOf(a.band);
  return h(
    "ol",
    { class: "band-scale", "aria-label": `Readiness: ${a.band.label}, step ${idx + 1} of ${BANDS.length}` },
    BANDS.map((b, i) => h("li", { class: i === idx ? `on tone-${b.tone}` : "", "aria-current": i === idx ? "step" : undefined }, b.label)),
  );
}

export function nextStepLine(a) {
  if (a.next) {
    const n = a.next.fixes.length;
    return h(
      "p",
      { class: "next-step" },
      `Fix ${n} thing${n === 1 ? "" : "s"} to reach `,
      h("strong", { class: `tone-${a.next.band.tone}` }, a.next.band.label),
      ".",
    );
  }
  if (a.potentialBand !== a.band) {
    return h("p", { class: "next-step" }, "Once your file is complete: ", h("strong", { class: `tone-${a.potentialBand.tone}` }, a.potentialBand.label), ".");
  }
  return null;
}

// Fixed ramp: High fills three bars, Medium two, Low one. Direction is an arrow and a word, not colour alone.
export function impactChip(points) {
  const up = points >= 0;
  const level = impactLevel(points);
  const filled = { High: 3, Medium: 2, Low: 1 }[level];
  const meaning = up ? "Helps your application" : "Hurts your application";
  return h(
    "span",
    { class: `impact ${up ? "tone-good" : "tone-bad"}`, title: meaning },
    mark(up ? "up" : "down", meaning),
    h(
      "span",
      { class: "impact-bars", "aria-hidden": "true" },
      [1, 2, 3].map((i) => h("i", { class: i <= filled ? "on" : "" })),
    ),
    h("span", { class: "impact-word" }, level),
  );
}
