const assert = require("node:assert/strict");
const fs = require("node:fs");
const test = require("node:test");
const vm = require("node:vm");

function inputGuard() {
  const context = vm.createContext({ window: {} });
  vm.runInContext(fs.readFileSync("input-guard.js", "utf8"), context);
  return context.window.InputGuard;
}

test("ideal-image text is accepted even when it has no registered phrase", () => {
  const ideal = "俳優のような静かな印象にしたい";
  const result = inputGuard().validateAestheticRequest(ideal);
  assert.equal(result.ok, true);
  assert.equal(result.sanitized, ideal);
  assert.equal(result.original, ideal);
});

test("registered phrases remain available for local keyword matching", () => {
  const result = inputGuard().validateAestheticRequest("鼻筋を自然に整えたい");
  assert.equal(result.ok, true);
  assert.equal(result.sanitized, "鼻、鼻筋、自然");
  assert.equal(result.original, "鼻筋を自然に整えたい");
});
