import assert from "node:assert/strict";
import test from "node:test";

const { mentionsByEngine } = await import("./blog-mentions.ts");

const engines = [
  { slug: "neo4j", name: "Neo4j" },
  { slug: "ladybugdb", name: "LadybugDB" },
  { slug: "traverse", name: "Traverse" },
  { slug: "apache-age", name: "Apache AGE" },
  { slug: "duckdb", name: "DuckDB" },
  { slug: "kuzu", name: "Kuzu", aliases: ["KuzuDB"] },
];
const ids = (map, slug) => (map.get(slug) ?? []).map((p) => p.id);

test("matches whole names, case-sensitively", () => {
  const map = mentionsByEngine([{ id: "a", body: "LadybugDB keeps climbing; neo4j in lower case does not count." }], engines);
  assert.deepEqual(ids(map, "ladybugdb"), ["a"]);
  assert.deepEqual(ids(map, "neo4j"), []);
});

test("does not match a name inside a longer word or slug", () => {
  const map = mentionsByEngine([{ id: "a", body: "Neo4jX and DuckDB-Wasm and myDuckDB" }], engines);
  assert.deepEqual(ids(map, "neo4j"), []);
  assert.deepEqual(ids(map, "duckdb"), []);
});

test("counts a link to the profile", () => {
  const map = mentionsByEngine([{ id: "a", body: "See [the extension](/db/apache-age/)." }], engines);
  assert.deepEqual(ids(map, "apache-age"), ["a"]);
});

test("needs a link for names that are ordinary words", () => {
  const map = mentionsByEngine(
    [{ id: "a", body: "Traverse the graph twice." }, { id: "b", body: "[Traverse](/db/traverse/) shipped." }],
    engines,
  );
  assert.deepEqual(ids(map, "traverse"), ["b"]);
});

test("ignores fenced code", () => {
  const map = mentionsByEngine([{ id: "a", body: "Text.\n```\nimport Neo4j\n```\n" }], engines);
  assert.deepEqual(ids(map, "neo4j"), []);
});

test("matches an alias like the name", () => {
  const map = mentionsByEngine([{ id: "a", body: "the successor to [KuzuDB](https://github.com/kuzudb/kuzu)" }], engines);
  assert.deepEqual(ids(map, "kuzu"), ["a"]);
});

const { featuresByEngine } = await import("./blog-mentions.ts");
const post = (id, title, body) => ({ id, title, body });

test("features an engine named in the title, however rarely the body names it", () => {
  const body = "Mostly about DuckDB. DuckDB. DuckDB.";
  const map = featuresByEngine([post("a", "How Neo4j got here", body)], engines);
  assert.deepEqual(ids(map, "neo4j"), ["a"]);
});

test("matches the title by alias but never by a link-only name", () => {
  const posts = [post("a", "KuzuDB after Kuzu", ""), post("b", "Traverse the graph", "")];
  const map = featuresByEngine(posts, engines);
  assert.deepEqual(ids(map, "kuzu"), ["a"]);
  assert.deepEqual(ids(map, "traverse"), []);
});

test("features an engine with a quarter of the post's mentions", () => {
  const body = ["LadybugDB", "Neo4j", "DuckDB", "Kuzu"].map((name) => `${name}. `.repeat(3)).join("");
  const map = featuresByEngine([post("a", "Round-up", body)], engines);
  assert.deepEqual(ids(map, "ladybugdb"), ["a"]);
  assert.deepEqual(ids(map, "kuzu"), ["a"]);
});

test("does not feature an engine below a quarter of the mentions", () => {
  const body = "LadybugDB, LadybugDB, LadybugDB. " + "Neo4j. ".repeat(10);
  const map = featuresByEngine([post("a", "Round-up", body)], engines);
  assert.deepEqual(ids(map, "ladybugdb"), []);
  assert.deepEqual(ids(map, "neo4j"), ["a"]);
});

test("needs three mentions even when the engine is the only one named", () => {
  const body = "LadybugDB and [LadybugDB](/db/ladybugdb/).";
  const map = featuresByEngine([post("a", "Notes", body)], engines);
  assert.deepEqual(ids(map, "ladybugdb"), ["a"]);
  const twice = featuresByEngine([post("b", "Notes", "LadybugDB and LadybugDB.")], engines);
  assert.deepEqual(ids(twice, "ladybugdb"), []);
});

test("counts profile links and leaves fenced code out", () => {
  const body = "See [the extension](/db/apache-age/) and [AGE](/db/apache-age/), then Apache AGE.\n"
    + "```\nNeo4j Neo4j Neo4j Neo4j\n```\n";
  const map = featuresByEngine([post("a", "Postgres", body)], engines);
  assert.deepEqual(ids(map, "apache-age"), ["a"]);
  assert.deepEqual(ids(map, "neo4j"), []);
});

test("features nothing in a post that names no engine", () => {
  assert.equal(featuresByEngine([post("a", "Graph theory", "Nodes and edges.")], engines).size, 0);
});
