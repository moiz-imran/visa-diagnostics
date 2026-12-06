import { test } from "vitest";
import assert from "node:assert/strict";
import { detectDestination } from "../src/lib/sites.js";

const cases = [
  ["https://visa.vfsglobal.com/pak/en/deu/book-an-appointment", "schengen"],
  ["https://visa.vfsglobal.com/pak/en/gbr/", "uk"],
  ["https://visa.vfsglobal.com/pak/en/can/", "canada"],
  ["https://visa.vfsglobal.com/pak/en/", "unknown"],
  ["https://fr.tlscontact.com/visa/pk/pkKHI2fr/home", "schengen"],
  ["https://france-visas.gouv.fr/en/web/france-visas/", "schengen"],
  ["https://www.gov.uk/standard-visitor", "uk"],
  ["https://www.gov.uk/browse/tax", null],
  ["https://visas-immigration.service.gov.uk/product/uk-visit-visa", "uk"],
  ["https://ceac.state.gov/genniv/", "us"],
  ["https://ais.usvisa-info.com/en-pk/niv", "us"],
  ["https://www.canada.ca/en/immigration-refugees-citizenship/services/visit-canada.html", "canada"],
  ["https://www.canada.ca/en/services/taxes.html", null],
  ["https://immi.homeaffairs.gov.au/visas/getting-a-visa", "australia"],
  ["https://smartservices.icp.gov.ae/echannels/web/client/default.html", "uae"],
  ["https://example.com/", null],
  ["not a url", null],
];

for (const [url, expected] of cases) {
  test(`${url} → ${expected}`, () => assert.equal(detectDestination(url), expected));
}
