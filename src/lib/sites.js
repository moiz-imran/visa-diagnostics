// Map a visa website URL to a destination id.

// ISO 3166 alpha-3 codes used in VFS / TLS / BLS paths for Schengen members.
const SCHENGEN_CODES = new Set([
  "aut",
  "bel",
  "che",
  "cze",
  "deu",
  "dnk",
  "esp",
  "est",
  "fin",
  "fra",
  "grc",
  "hrv",
  "hun",
  "isl",
  "ita",
  "lie",
  "ltu",
  "lux",
  "lva",
  "mlt",
  "nld",
  "nor",
  "pol",
  "prt",
  "svk",
  "svn",
  "swe",
  // two-letter variants some portals use
  "at",
  "be",
  "ch",
  "cz",
  "de",
  "dk",
  "es",
  "ee",
  "fi",
  "fr",
  "gr",
  "hr",
  "hu",
  "is",
  "it",
  "li",
  "lt",
  "lu",
  "lv",
  "mt",
  "nl",
  "no",
  "pl",
  "pt",
  "sk",
  "si",
  "se",
]);
const PATH_CODES = { gbr: "uk", can: "canada", aus: "australia", usa: "us", are: "uae" };

const HOST_RULES = [
  [/(^|\.)france-visas\.gouv\.fr$/, "schengen"],
  [/(^|\.)digital\.diplo\.de$/, "schengen"],
  [/(^|\.)auswaertiges-amt\.de$/, "schengen"],
  [/(^|\.)prenotami\.esteri\.it$/, "schengen"],
  [/(^|\.)blsspainvisa\.com$/, "schengen"],
  [/(^|\.)blsspainglobal\.com$/, "schengen"],
  [/(^|\.)visas-immigration\.service\.gov\.uk$/, "uk"],
  [/(^|\.)ceac\.state\.gov$/, "us"],
  [/(^|\.)travel\.state\.gov$/, "us"],
  [/(^|\.)usvisa-info\.com$/, "us"],
  [/(^|\.)ustraveldocs\.com$/, "us"],
  [/(^|\.)ircc\.canada\.ca$/, "canada"],
  [/(^|\.)cic\.gc\.ca$/, "canada"],
  [/(^|\.)immi\.homeaffairs\.gov\.au$/, "australia"],
  [/(^|\.)online\.immi\.gov\.au$/, "australia"],
  [/(^|\.)icp\.gov\.ae$/, "uae"],
  [/(^|\.)gdrfad\.gov\.ae$/, "uae"],
];

// Multi-country portals: the destination is in the URL path.
const MULTI_COUNTRY_HOSTS = [/(^|\.)vfsglobal\.com$/, /(^|\.)tlscontact\.com$/, /(^|\.)blsinternational\.com$/];

export function detectDestination(rawUrl) {
  let url;
  try {
    url = new URL(rawUrl);
  } catch {
    return null;
  }
  const host = url.hostname.toLowerCase();
  const path = url.pathname.toLowerCase();

  for (const [re, dest] of HOST_RULES) if (re.test(host)) return dest;

  if (host === "www.gov.uk" || host === "gov.uk") {
    // Manifest patterns also match query strings. This path check is the real filter.
    return /visa|visit|immigration|uk-visa/.test(path) ? "uk" : null;
  }
  if (host === "www.canada.ca") {
    return path.includes("immigration-refugees-citizenship") ? "canada" : null;
  }

  if (MULTI_COUNTRY_HOSTS.some((re) => re.test(host))) {
    // e.g. visa.vfsglobal.com/pak/en/deu/  or  /pak/en/gbr/
    const segments = path.split("/").filter(Boolean);
    for (const seg of segments.slice(1)) {
      if (PATH_CODES[seg]) return PATH_CODES[seg];
      if (SCHENGEN_CODES.has(seg) && seg !== "en") return "schengen";
    }
    // tlscontact subdomains like "fr.tlscontact.com"
    const sub = host.split(".")[0];
    if (SCHENGEN_CODES.has(sub)) return "schengen";
    if (sub === "uk" || sub === "gb") return "uk";
    return "unknown";
  }
  return null;
}
