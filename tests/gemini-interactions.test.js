const test = require("node:test");
const assert = require("node:assert/strict");
const { completeImageInteraction } = require("../gemini-interactions");

test("waits for an in-progress image interaction and returns its completed image", async () => {
  let polls = 0;
  const result = await completeImageInteraction({ id: "job/one", status: "in_progress" }, {
    apiKey: "test-key",
    pollIntervalMs: 0,
    fetchImpl: async (url, options) => {
      assert.equal(url, "https://generativelanguage.googleapis.com/v1beta/interactions/job%2Fone");
      assert.equal(options.headers["x-goog-api-key"], "test-key");
      polls += 1;
      return { ok: true, json: async () => polls === 1 ? { id: "job/one", status: "in_progress" } : { id: "job/one", status: "completed", output_image: { data: "abc" } } };
    }
  });
  assert.equal(polls, 2);
  assert.equal(result.output_image.data, "abc");
});

test("surfaces failed interactions instead of treating them as an empty image response", async () => {
  await assert.rejects(
    completeImageInteraction({ status: "failed", error: { message: "image quota exceeded" } }),
    /image quota exceeded/
  );
});
