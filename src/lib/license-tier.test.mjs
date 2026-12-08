import assert from "node:assert/strict";
import test from "node:test";

const { licenseTier, isOpenSource, licenseSchema } = await import("./license-tier.ts");

// Every licence string in the catalogue, with the tier it must land in.
const EXPECTED = {
  "Apache-2.0": "Permissive",
  "MIT": "Permissive",
  "BSD-3-Clause": "Permissive",
  "MPL-2.0": "Permissive",
  "PostgreSQL": "Permissive",
  "MIT OR Apache-2.0": "Permissive",
  "Apache-2.0 OR MIT": "Permissive",
  "Zlib OR MIT OR Apache-2.0": "Permissive",
  "MPL-1.1": "Permissive",
  "GPL-3.0": "Copyleft",
  "GPL-2.0": "Copyleft",
  "AGPL-3.0": "Copyleft",
  "OSL-3.0": "Copyleft",
  "GPL-3.0 OR AGPL-3.0": "Copyleft",
  "LGPL-2.1 OR GPL-2.0 OR Apache-2.0": "Permissive",
  "GPL-1.0-or-later OR Artistic-1.0-Perl": "Permissive",
  "Artistic-1.0-Perl OR GPL-1.0-or-later": "Permissive",
  "SSPL-1.0 OR AGPL-3.0-only": "Copyleft",
  "Proprietary": "Proprietary",
  "BUSL-1.1": "Other",
  "SSPL-1.0": "Other",
  "Elastic-2.0": "Other",
  "MIT + Commons Clause": "Other",
  // Spellings that appear in the rankings snapshot rather than the catalogue.
  "BSL-1.1": "Other",
  "ELv2": "Other",
  "Artistic-2.0": "Permissive",
  "EPL-2.0": "Copyleft",
  "LGPL-2.1": "Copyleft",
  "BSL-1.0": "Permissive",
};

test("classifies every catalogue licence", () => {
  for (const [license, tier] of Object.entries(EXPECTED)) {
    assert.equal(licenseTier(license), tier, license);
  }
});

test("an OR expression takes the most open of its options, in any order", () => {
  assert.equal(licenseTier("SSPL-1.0 OR AGPL-3.0-only"), "Copyleft");
  assert.equal(licenseTier("AGPL-3.0-only OR SSPL-1.0"), "Copyleft");
  assert.equal(licenseTier("BUSL-1.1 OR MIT"), "Permissive");
  assert.equal(licenseTier("Proprietary OR SSPL-1.0"), "Other");
  assert.equal(licenseTier("BUSL-1.1 OR Elastic-2.0"), "Other");
});

test("an AND expression is not a choice: it takes the least open of its parts", () => {
  assert.equal(licenseTier("MIT AND SSPL-1.0"), "Other");
  assert.equal(licenseTier("SSPL-1.0 AND MIT"), "Other");
  assert.equal(licenseTier("Apache-2.0 AND GPL-3.0"), "Copyleft");
  assert.equal(licenseTier("MIT AND BSD-3-Clause"), "Permissive");
});

test("AND binds tighter than OR, and parentheses group", () => {
  assert.equal(licenseTier("MIT AND SSPL-1.0 OR AGPL-3.0-only"), "Copyleft");
  assert.equal(licenseTier("MIT AND (SSPL-1.0 OR AGPL-3.0-only)"), "Copyleft");
  assert.equal(licenseTier("(MIT OR SSPL-1.0) AND BUSL-1.1"), "Other");
  assert.equal(
    licenseTier("BSD-3-Clause AND (SSPL-1.0 OR AGPL-3.0-only) AND (LicenseRef-RSALv2 OR SSPL-1.0 OR AGPL-3.0-only)"),
    "Copyleft",
  );
});

test("WITH exceptions and non-SPDX phrases stay one licence", () => {
  assert.equal(licenseTier("Apache-2.0 WITH LLVM-exception"), "Permissive");
  assert.equal(licenseTier("GPL-3.0-or-later WITH GCC-exception-3.1"), "Copyleft");
  assert.equal(licenseTier("MIT + Commons Clause OR SSPL-1.0"), "Other");
});

test("source-available licences are not open source", () => {
  for (const license of ["BUSL-1.1", "BSL-1.1", "SSPL-1.0", "Elastic-2.0", "ELv2", "MIT + Commons Clause"]) {
    assert.equal(isOpenSource(license), false, license);
  }
  assert.equal(isOpenSource("MIT AND SSPL-1.0"), false);
  assert.equal(isOpenSource("Proprietary"), false);
  assert.equal(isOpenSource(null), false);
});

test("permissive and copyleft licences are open source", () => {
  for (const license of [
    "Apache-2.0", "MIT OR Apache-2.0", "GPL-3.0", "AGPL-3.0", "GPL-3.0 OR AGPL-3.0", "SSPL-1.0 OR AGPL-3.0-only",
  ]) {
    assert.equal(isOpenSource(license), true, license);
  }
});

test("links single SPDX identifiers and names licence expressions", () => {
  assert.equal(licenseSchema("Apache-2.0"), "https://spdx.org/licenses/Apache-2.0.html");
  assert.equal(licenseSchema("BUSL-1.1"), "https://spdx.org/licenses/BUSL-1.1.html");
  assert.deepEqual(licenseSchema("MIT OR Apache-2.0"), { "@type": "CreativeWork", name: "MIT OR Apache-2.0" });
  assert.deepEqual(licenseSchema("MIT + Commons Clause"), { "@type": "CreativeWork", name: "MIT + Commons Clause" });
  assert.equal(licenseSchema("Proprietary"), undefined);
  assert.equal(licenseSchema(undefined), undefined);
});
