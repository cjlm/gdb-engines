/**
 * The engines a team could most plausibly swap in for another, each with a one-line reason.
 *
 * Unlike the similarity map, which scores how alike two catalogue entries read, this answers
 * "what could replace it". A candidate must be active, deploy the same way and store the same
 * data model. Qualifying candidates rank by:
 *
 * 1. Lineage: a fork or successor of the engine, or the project it was forked from or succeeded,
 *    then a sibling fork or successor of the same parent.
 * 2. The same kind, then the same primary deployment shape (an embedded database and a library
 *    both run in the application's process), then an engine that only shares a shape as a second
 *    mode (a server database that can also run embedded, on an embedded engine's page).
 * 3. Overlap: sharing both a client protocol and a query language, ahead of sharing only one.
 * 4. Overall rank, so the established engines a team would look at first lead each group.
 * 5. Shared query languages and client protocols, each value weighted by how rare it is in the
 *    catalogue, as in scripts/lib/similarity.mjs. Between engines that both run in the
 *    application's process, a shared implementation language counts too.
 * 6. Name.
 *
 * A candidate needs lineage, a shared query language or a shared protocol to be listed at all.
 */
import { canonicalQueryLanguage } from './query-languages.mjs';

type Kind = 'database' | 'extension' | 'query-engine' | 'embedded' | 'library';
type Model = 'Property Graph' | 'RDF' | 'Multiple' | 'Other';
type Shape = 'server' | 'in-process' | 'extension' | 'query-engine';

export interface AlternativeEngine {
  slug: string;
  name: string;
  type: Model;
  kind: Kind;
  embeddable?: boolean | undefined;
  status: 'active' | 'inactive' | 'deprecated';
  implementationLanguage?: string | undefined;
  queryLanguages: string[];
  protocols: string[];
  /** Parent key to relation, as in the catalogue's `lineage` table. */
  lineage: Record<string, { relation: string; name?: string | undefined }>;
}

export interface Alternative {
  slug: string;
  name: string;
  reason: string;
}

export const MAX_ALTERNATIVES = 5;

/** Relations that make one project a drop-in descendant of another, phrased as in lineage.ts. */
const DESCENT: Record<string, string> = { fork: 'fork of', successor: 'successor to' };

/**
 * Protocols where sharing one means sharing client drivers. A general HTTP API, gRPC, Thrift,
 * a bare WebSocket or a native binary protocol is specific to each engine.
 */
const DRIVER_PROTOCOLS = new Set([
  'Bolt',
  'SPARQL Protocol',
  'Gremlin (WebSocket)',
  'Gremlin (HTTP)',
  'PostgreSQL wire',
  'Redis RESP',
  'JDBC/ODBC',
  'GraphQL (HTTP)',
]);

const PRIMARY_SHAPE: Record<Kind, Shape> = {
  database: 'server',
  embedded: 'in-process',
  library: 'in-process',
  extension: 'extension',
  'query-engine': 'query-engine',
};

const MODEL_WORDS: Record<Model, string> = {
  'Property Graph': 'property graph',
  RDF: 'RDF',
  Multiple: 'multi-model',
  Other: 'graph',
};

const KIND_NOUNS: Record<Kind, string> = {
  database: 'database',
  embedded: 'database',
  library: 'library',
  extension: 'extension',
  'query-engine': 'query engine',
};

/** Deployment shapes an engine can fill: its kind, plus in-process for an embeddable server. */
function shapes(engine: AlternativeEngine): Set<Shape> {
  const result = new Set<Shape>([PRIMARY_SHAPE[engine.kind]]);
  if (engine.kind === 'database' && engine.embeddable === true) result.add('in-process');
  return result;
}

const sharesShape = (a: AlternativeEngine, b: AlternativeEngine): boolean =>
  [...shapes(a)].some((shape) => shapes(b).has(shape));

const bothInProcess = (a: AlternativeEngine, b: AlternativeEngine): boolean =>
  shapes(a).has('in-process') && shapes(b).has('in-process');

/** Same data model; a multi-model engine stands in for a property graph or RDF store. */
function sameModel(a: Model, b: Model): boolean {
  if (a === b) return true;
  const graphOrRdf = (model: Model): boolean => model === 'Property Graph' || model === 'RDF';
  return (a === 'Multiple' && graphOrRdf(b)) || (b === 'Multiple' && graphOrRdf(a));
}

/** Query languages worth sharing: canonical labels, without engine-specific APIs. */
function languages(engine: AlternativeEngine): Set<string> {
  return new Set(
    engine.queryLanguages
      .map(canonicalQueryLanguage)
      .filter((language) => !/\bAPI$/.test(language) && language !== 'Unknown'),
  );
}

const driverProtocols = (engine: AlternativeEngine): Set<string> =>
  new Set(engine.protocols.filter((protocol) => DRIVER_PROTOCOLS.has(protocol)));

/** Information content of each value: log((n + 1) / (engines carrying it + 1)). */
function rarity(values: Set<string>[], n: number): Map<string, number> {
  const counts = new Map<string, number>();
  for (const set of values) {
    for (const value of set) counts.set(value, (counts.get(value) ?? 0) + 1);
  }
  return new Map([...counts].map(([value, count]) => [value, Math.log((n + 1) / (count + 1))]));
}

const shared = (left: Set<string>, right: Set<string>): string[] =>
  [...left].filter((value) => right.has(value));

const byWeight = (weights: Map<string, number>) => (a: string, b: string): number =>
  (weights.get(b) ?? 0) - (weights.get(a) ?? 0) || a.localeCompare(b);

const weightOf = (values: string[], weights: Map<string, number>): number =>
  values.reduce((sum, value) => sum + (weights.get(value) ?? 0), 0);

const sentence = (text: string): string => text.charAt(0).toUpperCase() + text.slice(1);

const article = (phrase: string): string =>
  /^[aeiou]|^RDF/i.test(phrase) ? `an ${phrase}` : `a ${phrase}`;

function descriptor(engine: AlternativeEngine): string {
  const model = MODEL_WORDS[engine.type];
  const prefix = engine.kind === 'embedded' ? 'embedded ' : '';
  return `${prefix}${model} ${KIND_NOUNS[engine.kind]}`;
}

interface Lineage {
  tier: number;
  reason: string;
}

/** How `candidate` descends from `engine` or shares a parent with it, if it does. */
function lineage(
  engine: AlternativeEngine,
  candidate: AlternativeEngine,
  nameOf: (key: string, fallback?: string) => string,
): Lineage | null {
  const down = candidate.lineage[engine.slug];
  const downPhrase = down && DESCENT[down.relation];
  if (downPhrase) {
    return { tier: 2, reason: `${sentence(downPhrase)} ${engine.name}` };
  }
  const up = engine.lineage[candidate.slug];
  if (up && DESCENT[up.relation]) {
    const reason = up.relation === 'fork'
      ? `${engine.name} is a fork of ${candidate.name}`
      : `${engine.name} is the successor to ${candidate.name}`;
    return { tier: 2, reason };
  }
  for (const [parent, link] of Object.entries(candidate.lineage)) {
    const own = engine.lineage[parent];
    const phrase = DESCENT[link.relation];
    if (!own || !DESCENT[own.relation] || !phrase) continue;
    const parentName = nameOf(parent, link.name ?? own.name);
    const reason = own.relation === link.relation
      ? `Also ${article(phrase)} ${parentName}`
      : `${sentence(phrase)} ${parentName}`;
    return { tier: 1, reason };
  }
  return null;
}

const list = (values: string[]): string => values.join(' and ');

interface Scored extends Alternative {
  tier: number;
  kinship: number;
  overlap: number;
  score: number;
  rank: number;
}

/**
 * Up to `limit` alternatives for every engine, keyed by slug. `ranks` holds overall ranks;
 * unranked engines sort after ranked ones.
 */
export function alternativesByEngine(
  engines: AlternativeEngine[],
  ranks: Map<string, number> = new Map(),
  limit = MAX_ALTERNATIVES,
): Map<string, Alternative[]> {
  const profiles = new Map(engines.map((engine) => [
    engine.slug,
    { languages: languages(engine), protocols: driverProtocols(engine) },
  ]));
  const languageWeights = rarity([...profiles.values()].map((p) => p.languages), engines.length);
  const protocolWeights = rarity([...profiles.values()].map((p) => p.protocols), engines.length);
  const implementationWeights = rarity(
    engines.map(({ implementationLanguage: language }) => new Set(language ? [language] : [])),
    engines.length,
  );
  const names = new Map(engines.map((engine) => [engine.slug, engine.name]));
  const nameOf = (key: string, fallback?: string): string => names.get(key) ?? fallback ?? key;

  function score(engine: AlternativeEngine, candidate: AlternativeEngine): Scored | null {
    if (candidate.slug === engine.slug || candidate.status !== 'active') return null;
    if (!sharesShape(engine, candidate) || !sameModel(engine.type, candidate.type)) return null;
    const descent = lineage(engine, candidate, nameOf);
    const own = profiles.get(engine.slug)!;
    const theirs = profiles.get(candidate.slug)!;
    const sharedLanguages = shared(own.languages, theirs.languages).sort(byWeight(languageWeights));
    const sharedProtocols = shared(own.protocols, theirs.protocols).sort(byWeight(protocolWeights));
    if (!descent && sharedLanguages.length === 0 && sharedProtocols.length === 0) return null;

    const sameImplementation = bothInProcess(engine, candidate)
      && Boolean(engine.implementationLanguage)
      && engine.implementationLanguage === candidate.implementationLanguage;
    const implementation = sameImplementation ? [engine.implementationLanguage!] : [];
    // 2 for the same kind, 1 for the same primary shape (embedded and library), else 0.
    const kinship = engine.kind === candidate.kind
      ? 2
      : Number(PRIMARY_SHAPE[engine.kind] === PRIMARY_SHAPE[candidate.kind]);
    return {
      slug: candidate.slug,
      name: candidate.name,
      reason: descent?.reason ?? compatibilityReason(engine, candidate, {
        languages: sharedLanguages.slice(0, 2),
        protocol: sharedProtocols[0],
        implementation: implementation[0],
      }),
      tier: descent?.tier ?? 0,
      kinship,
      overlap: Number(sharedLanguages.length > 0) + Number(sharedProtocols.length > 0),
      score: weightOf(sharedLanguages, languageWeights)
        + weightOf(sharedProtocols, protocolWeights)
        + weightOf(implementation, implementationWeights),
      rank: ranks.get(candidate.slug) ?? Infinity,
    };
  }

  const result = new Map<string, Alternative[]>();
  for (const engine of engines) {
    const ranked = engines
      .map((candidate) => score(engine, candidate))
      .filter((entry): entry is Scored => entry !== null)
      .sort((a, b) =>
        b.tier - a.tier
        || b.kinship - a.kinship
        || b.overlap - a.overlap
        || a.rank - b.rank
        || b.score - a.score
        || a.name.localeCompare(b.name))
      .slice(0, limit)
      .map(({ slug, name, reason }) => ({ slug, name, reason }));
    result.set(engine.slug, ranked);
  }
  return result;
}

interface Overlap {
  languages: string[];
  protocol: string | undefined;
  implementation: string | undefined;
}

/** "Speaks Bolt and runs Cypher, so the same drivers and queries work", and shorter variants. */
function compatibilityReason(
  engine: AlternativeEngine,
  candidate: AlternativeEngine,
  { languages: shared, protocol, implementation }: Overlap,
): string {
  if (protocol && shared.length > 0) {
    return `Speaks ${protocol} and runs ${list(shared)}, so the same drivers and queries work`;
  }
  if (protocol) return `Speaks ${protocol}, so the same client drivers work`;
  const alike = engine.type === candidate.type && engine.kind === candidate.kind;
  const what = `${article(descriptor(candidate))} with ${list(shared)}`;
  const built = implementation ? `, built in ${implementation}` : '';
  return alike ? `Also ${what}${built}` : `${sentence(what)}${built}`;
}
