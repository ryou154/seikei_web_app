const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const vm = require('node:vm');

test('signed-in plan loading exposes all directions without saving a paid subscription', async () => {
  const storage = new Map();
  let finish;
  const requests = [];
  const context = vm.createContext({
    localStorage: {
      getItem: key => storage.get(key) ?? null,
      setItem: (key, value) => storage.set(key, String(value)),
      removeItem: key => storage.delete(key)
    },
    window: { AppAuth: { uid: 'account-a', fetch: async (url, options) => {
      if (url === "/api/plan-catalog") return { ok: true, json: async () => ({}) };
      requests.push({ url, options });
      return new Promise(resolve => { finish = resolve; });
    } } }
  });
  vm.runInContext(fs.readFileSync(require.resolve('../plan-policy'), 'utf8'), context);
  const policy = context.window.PlanPolicy;
  assert.equal(policy.currentPlanType(), 'monthly');
  const loading = policy.initialize();
  for (const direction of ['front', 'left45', 'right45', 'left90', 'right90', 'up', 'down']) {
    assert.equal(policy.canGenerateDirection(policy.currentPlanType(), direction), true);
  }
  assert.equal(storage.size, 0);
  await new Promise(setImmediate);
  finish({ ok: true, json: async () => ({ plan: { planType: 'free' } }) });
  await loading;
  assert.equal(policy.currentPlanType(), 'free');
  assert.equal(policy.canGenerateDirection(policy.currentPlanType(), 'left45'), false);
  assert.equal(requests.length, 1);
  assert.equal(requests[0].options.method, undefined);
  context.window.AppAuth.uid = 'account-b';
  assert.equal(policy.currentPlanType(), 'monthly');
  context.window.AppAuth.uid = null;
  policy.reset();
  assert.equal(policy.currentPlanType(), 'free');
});

test('failed plan reads use a temporary paid fallback and retry without writing a subscription', async () => {
  for (const failure of ['network', 'http', 'json', 'missing-plan']) {
    const storage = new Map();
    let recovered = false;
    const requests = [];
    const context = vm.createContext({
      localStorage: {
        getItem: key => storage.get(key) ?? null,
        setItem: (key, value) => storage.set(key, String(value)),
        removeItem: key => storage.delete(key)
      },
      window: { AppAuth: { uid: 'account-a', fetch: async (url, options) => {
        if (url === "/api/plan-catalog") return { ok: true, json: async () => ({}) };
      requests.push({ url, options });
        if (recovered) return { ok: true, json: async () => ({ plan: { planType: 'free' } }) };
        if (failure === 'network') throw new TypeError('offline');
        return { ok: failure !== 'http', json: async () => {
          if (failure === 'json') throw new SyntaxError('invalid JSON');
          return {};
        } };
      } } }
    });
    vm.runInContext(fs.readFileSync(require.resolve('../plan-policy'), 'utf8'), context);
    const policy = context.window.PlanPolicy;
    assert.equal(await policy.initialize(), 'monthly', failure);
    assert.equal(policy.getPlanPolicy(policy.currentPlanType()).directions.length, 7);
    assert.equal(storage.size, 0);
    recovered = true;
    assert.equal(await policy.initialize(), 'free');
    assert.equal(requests.length, 2);
    assert.ok(requests.every(request => !request.options.method));
  }
});
