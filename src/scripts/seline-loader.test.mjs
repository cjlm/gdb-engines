import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import test from "node:test";
import vm from "node:vm";

const source = readFileSync(new URL("./seline-loader.js", import.meta.url), "utf8");

/** Runs the loader on a page at `search`, framed or not, and returns the script it adds. */
function load({ search = "", framed = false } = {}) {
  const appended = [];
  const document = {
    currentScript: {
      dataset: { src: "https://sln.example/ennui.js", apiHost: "https://sln.example", token: "t0k" },
    },
    createElement: (tag) => ({ tag, dataset: {} }),
    head: { append: (element) => appended.push(element) },
  };
  const window = {};
  window.self = window;
  window.top = framed ? {} : window;
  vm.runInNewContext(source, { document, window, location: { search }, URLSearchParams });
  assert.equal(appended.length, 1);
  return appended[0];
}

test("a page opened directly records its page view", () => {
  const script = load();
  assert.equal(script.id, "seline-script");
  assert.equal(script.src, "https://sln.example/ennui.js");
  assert.equal(script.async, true);
  assert.deepEqual(script.dataset, { apiHost: "https://sln.example", token: "t0k" });
});

test("a page loaded with ?embed skips the page view", () => {
  assert.equal(load({ search: "?embed" }).dataset.autoPageView, "false");
  assert.equal(load({ search: "?view=timeline&embed" }).dataset.autoPageView, "false");
});

test("a page inside a frame skips the page view without ?embed", () => {
  assert.equal(load({ framed: true }).dataset.autoPageView, "false");
});

test("a parameter that only starts with embed does not count", () => {
  assert.equal(load({ search: "?embedded=1" }).dataset.autoPageView, undefined);
});
