const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const vm = require('node:vm');
const policy = require('../plan-policy');

test('After direction controls are removed for free plans and retained for paid tiers', () => {
  const source = fs.readFileSync(require.resolve('../script.js'), 'utf8');
  const start = source.indexOf('function renderDirectionalAfterViewer(');
  const end = source.indexOf('function renderDirectionalBeforeViewer(', start);
  for (const tier of ['free', 'trial', 'monthly', 'annual']) {
    let removed = false;
    const status = { textContent: '正面のAfter画像' };
    const container = {
      innerHTML: '',
      querySelector: selector => selector === '.directional-after-controls'
        ? { remove() { removed = true; } } : status,
      querySelectorAll: () => []
    };
    const context = vm.createContext({ isPaidPlan: () => policy.isPaidPlan(tier), getSimulationDirections: () => policy.getPlanPolicy(tier).directions });
    vm.runInContext(source.slice(start, end), context);
    context.renderDirectionalAfterViewer(container, 'test-image', {
      faceAnalysis: { scan: { completed: true, views: {} } }
    });
    assert.equal(removed, tier === 'free', tier);
    if (tier === 'free') assert.match(status.textContent, /正面/);
  }
});

test('selected photos are front-only even for paid plans', () => {
  const source = fs.readFileSync(require.resolve('../script.js'), 'utf8');
  assert.match(source, /const hasGuidedScan = result\.faceAnalysis\?\.scan\?\.completed === true/);
  assert.match(source, /new Set\(hasGuidedScan \? getSimulationDirections\(\) : \["front"\]\)/);
  assert.match(source, /if \(hasGuidedScan\) \{[\s\S]*generateDirectionalAfterImages/);
  assert.match(source, /if \(!hasGuidedScan \|\| allowedDirections\.size <= 1\)/);
});
