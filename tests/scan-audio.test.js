const test = require("node:test");
const assert = require("node:assert/strict");
const fs = require("node:fs");
const path = require("node:path");

const root = path.resolve(__dirname, "..");
const script = fs.readFileSync(path.join(root, "script.js"), "utf8");
const server = fs.readFileSync(path.join(root, "server.js"), "utf8");

test("guided scan uses dedicated 45-degree audio files", () => {
  assert.match(script, /left45: new Audio\("\/assets\/scan-audio\/left45\.mp3"\)/);
  assert.match(script, /right45: new Audio\("\/assets\/scan-audio\/right45\.mp3"\)/);
  assert.match(server, /"\/assets\/scan-audio\/left45\.mp3"/);
  assert.match(server, /"\/assets\/scan-audio\/right45\.mp3"/);
  assert.ok(fs.statSync(path.join(root, "assets", "scan-audio", "left45.mp3")).size > 0);
  assert.ok(fs.statSync(path.join(root, "assets", "scan-audio", "right45.mp3")).size > 0);
});

test("scan audio playback errors are not silently swallowed", () => {
  assert.match(script, /Scan audio playback failed/);
  assert.match(script, /Scan feedback audio playback failed/);
});
