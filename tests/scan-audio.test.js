const test = require("node:test");
const assert = require("node:assert/strict");
const fs = require("node:fs");
const path = require("node:path");

const root = path.resolve(__dirname, "..");
const script = fs.readFileSync(path.join(root, "script.js"), "utf8");
const server = fs.readFileSync(path.join(root, "server.js"), "utf8");
const app = fs.readFileSync(path.join(root, "app.html"), "utf8");

test("face scan waits for the camera preview and remains user-triggered", () => {
  assert.match(app, /id="camera-preview"[^>]*autoplay[^>]*muted[^>]*playsinline/);
  assert.match(script, /async function waitForCameraPreview/);
  assert.match(script, /const previewReady = await waitForCameraPreview\(\)/);
  assert.match(script, /void startGuidedScan\(\)/);
});

test("guided scan uses dedicated 45-degree audio files", () => {
  assert.match(script, /left45: new Audio\("\/assets\/scan-audio\/left45\.mp3"\)/);
  assert.match(script, /right45: new Audio\("\/assets\/scan-audio\/right45\.mp3"\)/);
  assert.match(server, /"\/assets\/scan-audio\/left45\.mp3"/);
  assert.match(server, /"\/assets\/scan-audio\/right45\.mp3"/);
  assert.ok(fs.statSync(path.join(root, "assets", "scan-audio", "left45.mp3")).size > 0);
  assert.ok(fs.statSync(path.join(root, "assets", "scan-audio", "right45.mp3")).size > 0);
  assert.match(server, /"\.mp3":\s*"audio\/mpeg"/);
});

test("scan audio playback errors are not silently swallowed", () => {
  assert.match(script, /Scan audio playback failed/);
  assert.match(script, /Scan feedback audio playback failed/);
  assert.match(script, /scan-audio-enable/);
  assert.match(script, /unlockScanAudio\("intro"\)/);
  assert.match(script, /unlockScanAudio\("front"\)/);
});

test("directional After generation is anchored to the front result and runs in order", () => {
  assert.match(script, /const directions = \["front", \.\.\.configuredDirections\.filter/);
  assert.match(script, /result\.canonicalAfterImage = generatedImage/);
  assert.match(script, /const canonicalAfterImage = result\.canonicalAfterImage \|\| frontImage/);
  assert.match(script, /createGeminiAfterImage\(result, canonicalAfterImage, direction\)/);
  assert.match(server, /locked canonical generated front After image/);
  assert.match(server, /Directional consistency requirement/);
});
