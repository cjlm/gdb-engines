import assert from "node:assert/strict";
import test from "node:test";

const { categoryLabel } = await import("./kind-labels.ts");

test("names every kind as a graph product, qualifier first", () => {
  assert.equal(categoryLabel("database"), "Graph Database");
  assert.equal(categoryLabel("embedded"), "Embedded Graph Database");
  assert.equal(categoryLabel("extension"), "Graph Database Extension");
  assert.equal(categoryLabel("query-engine"), "Graph Query Engine");
  assert.equal(categoryLabel("library"), "Graph Library");
});
