const test = require("node:test");
const assert = require("node:assert/strict");
const { createStore } = require("../account-store");

function memoryStore() {
  let record;
  const ref = { collection() { return { doc() { return { async get() { return { data: () => structuredClone(record) }; } }; } }; } };
  const db = {
    collection() { return { doc() { return ref; } }; },
    async runTransaction(callback) {
      return callback({
        async get() { return { data: () => structuredClone(record) }; },
        set(_target, value) { record = structuredClone(value); }
      });
    }
  };
  return createStore(db);
}

test("directions require a completed front and share one simulation", async () => {
  const store = memoryStore();
  const args = ["user", "2026-12", 10, "monthly", "operation-00000001", true];
  assert.equal((await store.consumeSimulation(...args, "left45")).missingFront, true);
  assert.equal((await store.consumeSimulation(...args, "front")).ok, true);
  assert.equal((await store.consumeSimulation(...args, "front")).duplicate, true);
  assert.equal((await store.consumeSimulation(...args, "left45")).duplicate, true);
  assert.equal(await store.finishSimulationDirection(args[0], args[1], args[4], "front", true), true);
  for (const direction of ["left45", "right45", "left90", "right90", "up", "down"]) {
    assert.equal((await store.consumeSimulation(...args, direction)).directionOnly, true);
    assert.equal((await store.consumeSimulation(...args, direction)).duplicate, true);
    assert.equal(await store.finishSimulationDirection(args[0], args[1], args[4], direction, true), true);
    assert.equal((await store.consumeSimulation(...args, direction)).duplicate, true);
  }
  assert.equal((await store.usage(args[0], args[1])).simulations, 1);
});

test("a failed direction can be retried without consuming another simulation", async () => {
  const store = memoryStore();
  const args = ["user", "2026-12", 10, "monthly", "operation-00000002", true];
  await store.consumeSimulation(...args, "front");
  await store.finishSimulationDirection(args[0], args[1], args[4], "front", true);
  await store.consumeSimulation(...args, "left45");
  await store.finishSimulationDirection(args[0], args[1], args[4], "left45", false);
  assert.equal((await store.consumeSimulation(...args, "left45")).directionOnly, true);
  assert.equal((await store.usage(args[0], args[1])).simulations, 1);
  await store.refundSimulation(args[0], args[1], args[4]);
  assert.equal((await store.usage(args[0], args[1])).simulations, 0);
});
