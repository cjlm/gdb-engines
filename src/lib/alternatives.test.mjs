import assert from "node:assert/strict";
import test from "node:test";

const { alternativesByEngine, MAX_ALTERNATIVES } = await import("./alternatives.ts");

/** A catalogue entry with neutral defaults: an active, server property graph database. */
const engine = (slug, fields = {}) => ({
  slug,
  name: fields.name ?? slug.toUpperCase(),
  type: "Property Graph",
  kind: "database",
  status: "active",
  queryLanguages: [],
  protocols: [],
  lineage: {},
  ...fields,
});

const alternatives = (engines, slug, ranks) => alternativesByEngine(engines, ranks).get(slug);
const slugs = (engines, slug, ranks) =>
  alternatives(engines, slug, ranks).map((entry) => entry.slug);
const reasons = (engines, slug) => alternatives(engines, slug).map((entry) => entry.reason);
const CYPHER = { queryLanguages: ["Cypher"] };
const from = (parent, relation) => ({ lineage: { [parent]: { relation } } });

test("an engine nothing can replace gets no alternatives", () => {
  const engines = [
    engine("tiger", { queryLanguages: ["GSQL"], protocols: ["HTTP/REST"] }),
    engine("nebula", { queryLanguages: ["nGQL"], protocols: ["Thrift"] }),
  ];
  assert.deepEqual(alternatives(engines, "tiger"), []);
});

test("missing languages and protocols leave nothing to share", () => {
  const engines = [engine("bare"), engine("other"), engine("cypher", CYPHER)];
  assert.deepEqual(alternatives(engines, "bare"), []);
  assert.deepEqual(alternatives(engines, "cypher"), []);
});

test("engine-specific APIs and protocols are not shared ground", () => {
  const engines = [
    engine("a", { queryLanguages: ["Custom API"], protocols: ["HTTP/REST", "gRPC", "Thrift"] }),
    engine("b", { queryLanguages: ["Custom API"], protocols: ["HTTP/REST", "gRPC", "Thrift"] }),
  ];
  assert.deepEqual(alternatives(engines, "a"), []);
});

test("inactive and deprecated engines are never listed", () => {
  const engines = [
    engine("page", { queryLanguages: ["Cypher"] }),
    engine("gone", { queryLanguages: ["Cypher"], status: "inactive" }),
    engine("old", { queryLanguages: ["Cypher"], status: "deprecated" }),
    engine("live", { queryLanguages: ["Cypher"] }),
  ];
  assert.deepEqual(slugs(engines, "page"), ["live"]);
});

test("a deprecated engine still gets alternatives on its own page", () => {
  const engines = [
    engine("kuzu", { name: "Kuzu", kind: "embedded", status: "deprecated", ...CYPHER }),
    engine("ladybug", { kind: "embedded", ...CYPHER, ...from("kuzu", "fork") }),
  ];
  assert.deepEqual(alternatives(engines, "kuzu"), [
    { slug: "ladybug", name: "LADYBUG", reason: "Fork of Kuzu" },
  ]);
});

test("lineage ranks first, in either direction, then siblings", () => {
  const shared = { queryLanguages: ["Cypher", "GQL"], protocols: ["Bolt"] };
  const engines = [
    engine("parent", { name: "Parent", queryLanguages: ["Cypher"] }),
    engine("child", { name: "Child", ...CYPHER, ...from("parent", "successor") }),
    engine("twin", { name: "Twin", ...CYPHER, ...from("parent", "successor") }),
    engine("loose", { name: "Loose", ...CYPHER, ...from("parent", "inspired-by") }),
    engine("lookalike", { name: "Lookalike", ...shared }),
  ];
  assert.deepEqual(reasons(engines, "parent"), [
    "Successor to Parent",
    "Successor to Parent",
    "Also a property graph database with Cypher",
    "Also a property graph database with Cypher",
  ]);
  assert.deepEqual(alternatives(engines, "child").slice(0, 2), [
    { slug: "parent", name: "Parent", reason: "Child is the successor to Parent" },
    { slug: "twin", name: "Twin", reason: "Also a successor to Parent" },
  ]);
});

test("siblings name a parent outside the catalogue and differing relations", () => {
  const engines = [
    engine("a", { lineage: { titan: { relation: "fork", name: "Titan" } } }),
    engine("b", { lineage: { titan: { relation: "successor", name: "Titan" } } }),
    engine("c", { lineage: { titan: { relation: "fork", name: "Titan" } } }),
  ];
  assert.deepEqual(alternatives(engines, "a"), [
    { slug: "b", name: "B", reason: "Successor to Titan" },
    { slug: "c", name: "C", reason: "Also a fork of Titan" },
  ]);
});

test("the page engine as a fork names its upstream project", () => {
  const engines = [
    engine("neo4j", { name: "Neo4j", status: "active", queryLanguages: ["Cypher"] }),
    engine("ongdb", { name: "ONgDB", ...CYPHER, ...from("neo4j", "fork") }),
  ];
  assert.equal(alternatives(engines, "ongdb")[0].reason, "ONgDB is a fork of Neo4j");
});

test("data models must match, with Multiple standing in for property graph or RDF", () => {
  const sparql = { queryLanguages: ["SPARQL"], protocols: ["SPARQL Protocol"] };
  const engines = [
    engine("rdf", { type: "RDF", ...sparql }),
    engine("multi", { type: "Multiple", ...sparql }),
    engine("pg", { type: "Property Graph", ...sparql }),
    engine("other", { type: "Other", ...sparql }),
  ];
  assert.deepEqual(slugs(engines, "rdf"), ["multi"]);
  assert.deepEqual(slugs(engines, "multi"), ["pg", "rdf"]);
  assert.deepEqual(slugs(engines, "pg"), ["multi"]);
  assert.deepEqual(slugs(engines, "other"), []);
});

test("deployment shapes must match", () => {
  const cypher = { queryLanguages: ["Cypher"] };
  const engines = [
    engine("embedded", { kind: "embedded", ...cypher }),
    engine("library", { kind: "library", ...cypher }),
    engine("server", { kind: "database", embeddable: false, ...cypher }),
    engine("dual", { kind: "database", embeddable: true, ...cypher }),
    engine("extension", { kind: "extension", embeddable: true, ...cypher }),
    engine("engine", { kind: "query-engine", ...cypher }),
  ];
  assert.deepEqual(slugs(engines, "embedded"), ["library", "dual"]);
  assert.deepEqual(slugs(engines, "server"), ["dual"]);
  assert.deepEqual(slugs(engines, "dual"), ["server", "embedded", "library"]);
  assert.deepEqual(slugs(engines, "extension"), []);
  assert.deepEqual(slugs(engines, "engine"), []);
});

test("between equally ranked engines, rarer shared values come first", () => {
  const sql = { queryLanguages: ["SQL"] };
  const common = Array.from({ length: 6 }, (_, i) => engine(`sql${i}`, sql));
  const engines = [
    ...common,
    engine("page", { queryLanguages: ["SQL", "Rel"] }),
    engine("sql", { name: "A", queryLanguages: ["SQL"] }),
    engine("rel", { name: "Z", queryLanguages: ["Rel"] }),
  ];
  assert.deepEqual(slugs(engines, "page").slice(0, 2), ["rel", "sql"]);
});

test("a highly ranked engine with a broader, common overlap beats a rare-language match", () => {
  const bolt = { queryLanguages: ["Cypher"], protocols: ["Bolt"] };
  const engines = [
    ...Array.from({ length: 3 }, (_, i) => engine(`bolt${i}`, bolt)),
    engine("page", { queryLanguages: ["Cypher", "GQL"], protocols: ["Bolt"] }),
    engine("popular", { name: "Popular", ...bolt }),
    engine("niche", { name: "Niche", queryLanguages: ["GQL"] }),
  ];
  const ranks = new Map([["popular", 2], ["niche", 140]]);
  assert.deepEqual(slugs(engines, "page", ranks), ["popular", "bolt0", "bolt1", "bolt2", "niche"]);
});

test("with the same kind of overlap, overall rank beats rarer shared values", () => {
  const engines = [
    ...Array.from({ length: 6 }, (_, i) => engine(`cypher${i}`, CYPHER)),
    engine("page", { queryLanguages: ["Cypher", "GQL"], protocols: ["Bolt"] }),
    engine("memgraph", { name: "Memgraph", queryLanguages: ["Cypher"], protocols: ["Bolt"] }),
    engine("broad", { name: "Broad", queryLanguages: ["Cypher", "GQL"], protocols: ["Bolt"] }),
  ];
  const ranks = new Map([["memgraph", 3], ["broad", 40]]);
  assert.deepEqual(slugs(engines, "page", ranks).slice(0, 2), ["memgraph", "broad"]);
  assert.deepEqual(slugs(engines, "page").slice(0, 2), ["broad", "memgraph"]);
});

test("query languages compare by canonical label", () => {
  const engines = [
    engine("page", { queryLanguages: ["openCypher"] }),
    engine("peer", { queryLanguages: ["Cypher"] }),
  ];
  assert.deepEqual(reasons(engines, "page"), ["Also a property graph database with Cypher"]);
});

test("a shared protocol means shared drivers", () => {
  const engines = [
    engine("neo4j", { queryLanguages: ["Cypher"], protocols: ["Bolt", "HTTP/REST"] }),
    engine("memgraph", { queryLanguages: ["openCypher"], protocols: ["Bolt"] }),
    engine("bolt-only", { queryLanguages: ["GQL"], protocols: ["Bolt"] }),
  ];
  assert.deepEqual(alternatives(engines, "neo4j").map((entry) => entry.reason), [
    "Speaks Bolt and runs Cypher, so the same drivers and queries work",
    "Speaks Bolt, so the same client drivers work",
  ]);
});

test("implementation language counts only between engines that run in process", () => {
  const cypher = { queryLanguages: ["Cypher"] };
  const engines = [
    engine("page", { kind: "embedded", implementationLanguage: "Zig", ...cypher }),
    engine("zig", { name: "Z", kind: "embedded", implementationLanguage: "Zig", ...cypher }),
    engine("rust", { name: "A", kind: "embedded", implementationLanguage: "Rust", ...cypher }),
    engine("server", { implementationLanguage: "Zig", ...cypher }),
    engine("server-peer", { implementationLanguage: "Zig", ...cypher }),
  ];
  assert.deepEqual(alternatives(engines, "page"), [
    {
      slug: "zig",
      name: "Z",
      reason: "Also an embedded property graph database with Cypher, built in Zig",
    },
    { slug: "rust", name: "A", reason: "Also an embedded property graph database with Cypher" },
  ]);
  assert.deepEqual(reasons(engines, "server"), ["Also a property graph database with Cypher"]);
});

test("a different kind or model drops the 'Also'", () => {
  const engines = [
    engine("page", { kind: "embedded", queryLanguages: ["SPARQL"], type: "RDF" }),
    engine("lib", { kind: "library", queryLanguages: ["SPARQL"], type: "RDF" }),
  ];
  assert.equal(alternatives(engines, "page")[0].reason, "An RDF library with SPARQL");
});

test("ties break by overall rank, unranked last, then by name", () => {
  const cypher = { queryLanguages: ["Cypher"] };
  const engines = [
    engine("page", cypher),
    engine("b", { name: "B", ...cypher }),
    engine("a", { name: "A", ...cypher }),
    engine("ranked", { name: "Z", ...cypher }),
  ];
  assert.deepEqual(slugs(engines, "page", new Map([["ranked", 3]])), ["ranked", "a", "b"]);
});

test(`lists at most ${MAX_ALTERNATIVES}`, () => {
  const peers = Array.from({ length: 9 }, (_, i) => engine(`peer${i}`, CYPHER));
  const engines = [engine("page", { queryLanguages: ["Cypher"] }), ...peers];
  assert.equal(alternatives(engines, "page").length, MAX_ALTERNATIVES);
});
