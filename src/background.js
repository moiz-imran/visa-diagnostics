// Service worker: opens the dashboard on install. The toolbar button toggles
// the panel on supported visa sites and opens the dashboard everywhere else.

const VISA_SITES = chrome.runtime
  .getManifest()
  .content_scripts[0].matches.map((p) => new RegExp(`^${p.replace(/[.+?^${}()|[\]\\]/g, "\\$&").replace(/\*/g, ".*")}$`));
const isVisaSite = (url) => VISA_SITES.some((re) => re.test(url ?? ""));

// Content scripts run inside other websites' pages. Keep stored data (API
// key, profile, reviews) out of their reach. They ask for what they need below.
chrome.storage.local.setAccessLevel({ accessLevel: "TRUSTED_CONTEXTS" }).catch(console.error);

chrome.runtime.onInstalled.addListener(({ reason }) => {
  if (reason === "install") chrome.runtime.openOptionsPage();
});

chrome.action.onClicked.addListener(async (tab) => {
  if (!tab.id || !isVisaSite(tab.url)) {
    chrome.runtime.openOptionsPage();
    return;
  }
  try {
    // The content script is normally already there; inject it for tabs opened before install.
    await chrome.scripting.executeScript({ target: { tabId: tab.id }, files: ["content.js"] });
    await chrome.tabs.sendMessage(tab.id, { type: "vd:toggle" });
  } catch {
    chrome.runtime.openOptionsPage();
  }
});

chrome.runtime.onMessage.addListener((msg, sender, sendResponse) => {
  if (msg?.type === "vd:open-dashboard") chrome.runtime.openOptionsPage();
  if (msg?.type === "vd:close-panel" && sender.tab?.id) chrome.tabs.sendMessage(sender.tab.id, { type: "vd:hide" });
  // The AI review consent runs on the dashboard, a top-level extension page.
  if (msg?.type === "vd:open-review" && /^[a-z_]+$/.test(msg.destinationId ?? "")) {
    chrome.tabs.create({ url: chrome.runtime.getURL(`options.html#review=${msg.destinationId}`) });
  }
  // The only stored value the content script gets.
  if (msg?.type === "vd:get-auto-open") {
    chrome.storage.local.get("settings").then(({ settings }) => sendResponse({ autoOpen: settings?.autoOpen !== false }));
    return true; // answer asynchronously
  }
});
