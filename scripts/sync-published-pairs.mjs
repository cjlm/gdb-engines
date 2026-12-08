#!/usr/bin/env node
/**
 * Appends newly generated pair pages to `src/data/published-pairs.ts`.
 *
 * The pre-generated set in `src/lib/comparisons.ts` is recomputed from each month's
 * ranking, so it both gains and loses pairs. The losing half is already handled: the
 * manifest is unioned back in, so nothing that shipped can 404. This covers the gaining
 * half, recording new pairs so they are protected from the *next* ranking shuffle too.
 *
 * Reads `dist/` rather than re-deriving the selection, so it records what actually
 * shipped. Run after a build:
 *
 *     npm run build && npm run sync-pairs
 *
 * Or read what the deployed site actually serves, which needs no build and no rankings
 * access:
 *
 *     npm run sync-pairs -- --from-site
 *
 * `--from-site` is the mode the scheduled job uses. A local build without the rankings
 * repo to hand falls back to no rankings and generates almost no pairs, so syncing from
 * `dist/` in that state silently records nothing: that is how 131 live pages went
 * unrecorded through two monthly refreshes. The deployed `/compare-index.json` carries the
 * set the live site generated, whatever this checkout can reach.
 */
import { readdirSync, readFileSync, writeFileSync, existsSync } from 'node:fs';

const DIST = 'dist/compare';
const MANIFEST = 'src/data/published-pairs.ts';
const VS = '-vs-';
const SITE_INDEX = 'https://gdb-engines.com/compare-index.json';

const fromSite = process.argv.includes('--from-site');

async function pairsFromSite() {
  const res = await fetch(SITE_INDEX, { headers: { accept: 'application/json' } });
  if (!res.ok) {
    console.error(`${SITE_INDEX} returned HTTP ${res.status}.`);
    process.exit(1);
  }
  const { pregenerated } = await res.json();
  if (!Array.isArray(pregenerated) || pregenerated.length === 0) {
    console.error(`${SITE_INDEX} carries no \`pregenerated\` array.`);
    process.exit(1);
  }
  return [...pregenerated].filter((slug) => slug.includes(VS)).sort();
}

function pairsFromDist() {
  if (!existsSync(DIST)) {
    console.error(`No ${DIST}. Run \`npm run build\` first, or pass --from-site.`);
    process.exit(1);
  }
  const names = readdirSync(DIST, { withFileTypes: true })
    .filter((e) => e.isDirectory() && e.name.includes(VS))
    .map((e) => e.name)
    .sort();
  if (names.length === 0) {
    console.error(`No pair directories under ${DIST}. Did the build fall back to no rankings?`);
    process.exit(1);
  }
  return names;
}

const built = fromSite ? await pairsFromSite() : pairsFromDist();

const source = readFileSync(MANIFEST, 'utf8');
const header = source.slice(0, source.indexOf('export const'));
const existing = new Set([...source.matchAll(/^ {2}'([^']+)',$/gm)].map((m) => m[1]));

const added = built.filter((slug) => !existing.has(slug));
const missing = [...existing].filter((slug) => !built.includes(slug));

if (missing.length > 0) {
  const where = fromSite ? 'are not served by the live site' : 'were not built';
  console.error(`${missing.length} manifest pair(s) ${where}. This should be impossible:`);
  for (const slug of missing.slice(0, 10)) console.error(`  ${slug}`);
  process.exit(1);
}

if (added.length === 0) {
  console.log(`No new pairs. Manifest has ${existing.size}.`);
  process.exit(0);
}

const all = [...existing, ...added].sort();
writeFileSync(MANIFEST, `${header}export const PUBLISHED_PAIRS: readonly string[] = [\n${all.map((s) => `  '${s}',`).join('\n')}\n];\n`);

console.log(`Added ${added.length} pair(s); manifest now has ${all.length}.`);
for (const slug of added.slice(0, 20)) console.log(`  + ${slug}`);
if (added.length > 20) console.log(`  ... and ${added.length - 20} more`);
