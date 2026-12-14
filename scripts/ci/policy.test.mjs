import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import test from 'node:test';
import { root } from './slices.mjs';

const read = path => readFileSync(resolve(root, path), 'utf8');
const workflow = read('.github/workflows/quality.yml');
const branch = read('.github/workflows/branch-ci.yml');
const protection = JSON.parse(read('.github/rulesets/main.json'));

test('main protection is active, PR-only, and requires the Actions check', () => {
  assert.equal(protection.enforcement, 'active');
  assert.deepEqual(protection.bypass_actors, []);
  assert.deepEqual(protection.conditions.ref_name.include, ['refs/heads/main']);
  const rules = Object.fromEntries(protection.rules.map(rule => [rule.type, rule.parameters ?? {}]));
  assert.ok(rules.pull_request.required_review_thread_resolution);
  assert.deepEqual(rules.pull_request.allowed_merge_methods, ['squash']);
  assert.ok(rules.deletion && rules.non_fast_forward);
  assert.equal(rules.required_status_checks.strict_required_status_checks_policy, true);
  assert.deepEqual(rules.required_status_checks.required_status_checks,
    [{ context: 'Strict Gate', integration_id: 15368 }]);
  assert.match(workflow, /^    name: Strict Gate$/m);
});

test('branch and protected workflows use pinned actions and read-only access', () => {
  for (const source of [workflow, branch]) {
    for (const action of source.matchAll(/^\s*-?\s*uses:\s*(\S+)/gm)) {
      assert.match(action[1], /@[0-9a-f]{40}$/);
    }
    assert.match(source, /^  contents: read$/m);
    assert.doesNotMatch(source, /: write\b|pull_request_target|continue-on-error: true|persist-credentials: true/);
  }
});

test('the protected gate has pre-merge and post-merge triggers and requires packaging', () => {
  assert.match(workflow, /^  pull_request:/m);
  assert.match(workflow, /^  merge_group:/m);
  assert.match(workflow, /^  push:\n    branches: \[main\]/m);
  assert.match(workflow, /^    needs: \[validation, delivery\]$/m);
  assert.match(workflow, /test "\$DELIVERY_RESULT" = success/);
  assert.match(workflow, /include-hidden-files: true/);
  assert.match(workflow, /\.delivery\/SHA256SUMS/);
  assert.doesNotMatch(workflow, /path: \.delivery\//);
  assert.match(workflow, /npm audit --audit-level=high/);
  assert.match(workflow, /npm run test:e2e/);
  assert.match(workflow, /node scripts\/ci\/package\.mjs/);
  assert.match(branch, /^    branches-ignore: \[main\]$/m);
});
