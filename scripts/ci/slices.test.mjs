import test from 'node:test';
import assert from 'node:assert/strict';
import { grade, validateCatalog, validateEvidence, verifyChangedFiles } from './slices.mjs';

const catalog = {
  minimumScore: 8,
  slices: [
    { id: 'first', title: 'First workflow', dependsOn: [], checks: ['unit', 'e2e'] },
    { id: 'care-ai', title: 'Care draft', dependsOn: ['first'], checks: ['unit', 'e2e', 'ai'] },
  ],
};
const product = 'frontend/src/app/page.jsx';
const path = 'delivery/evidence/first--manual.json';
const feasibility = Object.fromEntries(
  ['workflowFit', 'dataReadiness', 'implementation', 'verification', 'operationalSafety']
    .map(key => [key, { score: 2, evidence: 'Relevant checked evidence.' }]),
);
const record = {
  slice: 'first', kind: 'implementation', files: [product], scenarios: ['A workflow succeeds.'],
  feasibility, rollback: 'Turn off the slice flag.', limitations: 'Synthetic data only.',
};
const suite = ['frontend/tests/slices/first.test.mjs', 'frontend/tests/e2e/slices/first.spec.mjs'];

test('validates the catalog and scores a well-supported implementation', () => {
  assert.equal(validateCatalog(catalog).size, 2);
  const result = validateEvidence([{ path, record }], catalog, suite);
  assert.equal(result.byPath.get(path).score, 10);
  assert.equal(result.implemented.size, 1);
});

test('rejects a high-scoring slice with inadequate verification', () => {
  const score = { ...feasibility, verification: { score: 1, evidence: 'Smoke test only.' } };
  assert.throws(() => grade(score, 8), /Verification and operational safety/);
});

test('rejects evidence when an expected test file or parent slice is missing', () => {
  assert.throws(() => validateEvidence([{ path, record }], catalog, suite.slice(0, 1)), /missing e2e/);
  const child = { path: 'delivery/evidence/care-ai--draft.json', record: { ...record, slice: 'care-ai' } };
  assert.throws(() => validateEvidence([child], catalog), /required slices/);
});

test('keeps documentation-only changes light and requires exact product evidence', () => {
  const { byPath } = validateEvidence([{ path, record }], catalog, suite);
  assert.doesNotThrow(() => verifyChangedFiles(['docs/DELIVERY_HARNESS.md'], byPath));
  assert.throws(() => verifyChangedFiles([product], byPath), /one new evidence record/);
  assert.throws(() => verifyChangedFiles([product, path, 'supabase/config.toml'], byPath), /exact changed/);
  assert.throws(() => verifyChangedFiles([product, path], byPath, () => false), /append-only/);
  assert.doesNotThrow(() => verifyChangedFiles([product, path], byPath));
});

test('permits several verified slice records in merged batches only', () => {
  const second = 'delivery/evidence/first--fix.json';
  const changed = [product, 'frontend/public/favicon.svg', path, second];
  const byPath = new Map([[path, record], [second, { files: [changed[1]] }]]);
  assert.throws(() => verifyChangedFiles(changed, byPath), /one new evidence record/);
  assert.doesNotThrow(() => verifyChangedFiles(changed, byPath, () => true, true));
});

test('accepts example environment files and blocks private dotenv files', () => {
  assert.doesNotThrow(() => verifyChangedFiles(['frontend/.env.example'], new Map()));
  assert.throws(() => verifyChangedFiles(['frontend/.env.local'], new Map()), /Commit an \.env\.example/);
  assert.doesNotThrow(() => verifyChangedFiles(['frontend/.env.local'], new Map(), () => false));
});
