// Injects the Visa Diagnostics panel (an extension page in an iframe, so the
// visa site's CSS and scripts can't touch it) into the right side of the page.

import { detectDestination } from "./lib/sites.js";

const HOST_ID = "visa-diagnostics-panel-host";
const WIDTH = 400;
let isOpen = false;

function ensurePanel() {
  let host = document.getElementById(HOST_ID);
  if (host) return host;

  host = document.createElement("div");
  host.id = HOST_ID;
  const shadow = host.attachShadow({ mode: "closed" });
  shadow.innerHTML = `
    <style>
      :host { all: initial; }
      .frame { position: fixed; top: 0; right: 0; height: 100vh; width: ${WIDTH}px; max-width: 100vw;
        z-index: 2147483646; border: 0; border-left: 1px solid rgba(0,0,0,.15);
        box-shadow: -8px 0 24px rgba(0,0,0,.12); background: #fff; transition: transform .2s ease; }
      .tab { position: fixed; top: 40%; right: 0; z-index: 2147483647; writing-mode: vertical-rl;
        background: #2340c4; color: #fff; font: 600 13px system-ui, sans-serif; padding: 12px 6px;
        border: 0; border-radius: 3px 0 0 3px; cursor: pointer; box-shadow: -2px 2px 8px rgba(0,0,0,.2); }
      .hidden .frame { transform: translateX(100%); box-shadow: none; visibility: hidden; transition: transform .2s ease, visibility 0s .2s; }
      .open .tab { right: ${WIDTH}px; }
      @media (max-width: ${WIDTH + 40}px) { .open .tab { right: calc(100vw - 32px); } }
    </style>
    <div class="wrap hidden">
      <iframe class="frame" title="Visa Diagnostics"></iframe>
      <button class="tab" title="Visa Diagnostics">Visa docs</button>
    </div>`;
  const wrap = shadow.querySelector(".wrap");
  const frame = shadow.querySelector("iframe");
  const dest = detectDestination(location.href) ?? "";
  frame.src = chrome.runtime.getURL(`panel.html?dest=${encodeURIComponent(dest)}&embedded=1`);
  shadow.querySelector(".tab").addEventListener("click", () => setOpen(!isOpen));

  host._setOpen = (open) => {
    wrap.classList.toggle("open", open);
    wrap.classList.toggle("hidden", !open);
  };
  document.documentElement.appendChild(host);
  return host;
}

function setOpen(open) {
  isOpen = open;
  ensurePanel()._setOpen(open);
}

if (!window.__visaDiagnosticsLoaded) {
  window.__visaDiagnosticsLoaded = true;

  chrome.runtime.onMessage.addListener((msg) => {
    if (msg?.type === "vd:toggle") setOpen(!isOpen);
    if (msg?.type === "vd:hide") setOpen(false);
  });

  // Auto-open on recognised visa sites (the manifest only injects us there;
  // when injected via the toolbar button on another site, wait for the toggle).
  const dest = detectDestination(location.href);
  if (dest) {
    chrome.runtime
      .sendMessage({ type: "vd:get-auto-open" })
      .catch(() => null)
      .then((reply) => {
        // No reply (the worker was restarting): keep the side tab, open nothing.
        if (!reply?.autoOpen) {
          ensurePanel(); // keep the side tab available, collapsed
          return;
        }
        setOpen(true);
      });
  }
}
