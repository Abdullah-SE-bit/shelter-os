import { existsSync, readFileSync, readdirSync, statSync } from 'node:fs';
import { resolve, relative } from 'node:path';
import { fileURLToPath } from 'node:url';
import { spawnSync } from 'node:child_process';

export const root = fileURLToPath(new URL('../../', import.meta.url));
const tests = {
  unit: id => `frontend/tests/slices/${id}.test.mjs`,
  database: id => `supabase/tests/${id}.test.sql`,
  e2e: id => `frontend/tests/e2e/slices/${id}.spec.mjs`,
  ai: id => `evals/${id}.test.mjs`,
};
const dimensions = ['workflowFit', 'dataReadiness', 'implementation', 'verification', 'operationalSafety'];
const evidencePrefix = 'delivery/evidence/';
const slug = /^[a-z0-9]+(?:-[a-z0-9]+)*$/;

function requireCondition(condition, message) {
  if (!condition) throw new Error(message);
}

const readJSON = path => JSON.parse(readFileSync(resolve(root, path), 'utf8'));
const nonemptyText = value => typeof value === 'string' && value.trim().length > 0;

export function isProductFile(path) {
  return /^(frontend\/(src|public)\/|frontend\/next\.config\.mjs$|supabase\/(?!tests\/))/.test(path);
}

export function grade(feasibility, minimumScore) {
  requireCondition(feasibility && Object.keys(feasibility).length === dimensions.length,
    'Provide all five feasibility ratings.');
  let total = 0;
  for (const dimension of dimensions) {
    const value = feasibility[dimension];
    requireCondition(Number.isInteger(value?.score) && value.score >= 1 && value.score <= 2 &&
      nonemptyText(value.evidence), `${dimension} needs a score of 1 or 2 and supporting evidence.`);
    total += value.score;
  }
  requireCondition(feasibility.verification.score === 2 && feasibility.operationalSafety.score === 2,
    'Verification and operational safety must both score 2.');
  requireCondition(total >= minimumScore, `Feasibility ${total}/10 is below ${minimumScore}/10.`);
  return total;
}

export function validateCatalog(catalog) {
  requireCondition(Number.isInteger(catalog.minimumScore) &&
    catalog.minimumScore >= 8 && catalog.minimumScore <= 10, 'Minimum feasibility must be 8–10.');
  const entries = new Map();
  for (const slice of catalog.slices) {
    const { id, title, dependsOn, checks } = slice;
    requireCondition(slug.test(id) && nonemptyText(title) && !entries.has(id), `Invalid slice ${id}.`);
    requireCondition(Array.isArray(checks) && checks.includes('unit') && checks.includes('e2e') &&
      checks.every(check => Object.hasOwn(tests, check)) && new Set(checks).size === checks.length,
    `${id}: a slice must have unit and end-to-end checks and only supported check types.`);
    requireCondition(Array.isArray(dependsOn) && dependsOn.every(dependency => entries.has(dependency)),
      `${id}: dependencies must appear earlier in the catalog.`);
    entries.set(id, slice);
  }
  requireCondition(entries.size > 0, 'The slice catalog is empty.');
  return entries;
}

export function validateEvidence(data, catalog, located = []) {
  const entries = validateCatalog(catalog);
  const implemented = new Map();
  const byPath = new Map();
  for (const { path, record } of data) {
    const label = path.slice(evidencePrefix.length, -5).split('--');
    requireCondition(path.startsWith(evidencePrefix) && path.endsWith('.json') &&
      label.length === 2 && label[0] === record.slice && slug.test(label[1]), `Invalid evidence filename: ${path}.`);
    requireCondition(entries.has(record.slice), `Unknown slice: ${record.slice}.`);
    requireCondition(['implementation', 'maintenance'].includes(record.kind), `Invalid evidence kind in ${path}.`);
    requireCondition(Array.isArray(record.files) && record.files.length > 0 &&
      new Set(record.files).size === record.files.length &&
      record.files.every(file => typeof file === 'string' && isProductFile(file) &&
        !file.includes('\\') && !file.split('/').includes('..')), `List unique product paths in ${path}.`);
    requireCondition(Array.isArray(record.scenarios) && record.scenarios.length > 0 &&
      record.scenarios.every(nonemptyText) && nonemptyText(record.rollback) &&
      nonemptyText(record.limitations), `Scenarios, rollback and limitations are required in ${path}.`);
    const score = grade(record.feasibility, catalog.minimumScore);
    byPath.set(path, { ...record, score });
    if (record.kind === 'implementation') {
      requireCondition(!implemented.has(record.slice), `Duplicate implementation record for ${record.slice}.`);
      implemented.set(record.slice, entries.get(record.slice));
    }
  }
  for (const { slice } of byPath.values()) {
    requireCondition(implemented.has(slice), `Missing implementation evidence for ${slice}.`);
  }
  for (const { id, checks, dependsOn } of implemented.values()) {
    requireCondition(dependsOn.every(dependency => implemented.has(dependency)),
      `${id}: required slices must be implemented first.`);
    for (const check of checks) {
      const path = tests[check](id);
      requireCondition(located.includes(path), `${id}: missing ${check} test file ${path}.`);
    }
  }
  return { implemented, byPath };
}

export function verifyChangedFiles(changes, byPath, exists = () => true, batch = false) {
  const dotenvFiles = changes.filter(path => exists(path) &&
    /(?:^|\/)\.env(?:\..+)?$/.test(path) && !path.endsWith('/.env.example') && path !== '.env.example');
  requireCondition(dotenvFiles.length === 0, `Commit an .env.example instead of: ${dotenvFiles.join(', ')}`);
  const product = changes.filter(isProductFile);
  const evidence = changes.filter(path => path.startsWith(evidencePrefix));
  requireCondition(evidence.every(exists), 'Delivery evidence is append-only.');
  if (product.length === 0) {
    requireCondition(evidence.length === 0, 'Delivery evidence needs a product change.');
    return;
  }
  requireCondition(batch ? evidence.length > 0 : evidence.length === 1,
    'A product PR needs exactly one new evidence record. A merged batch needs evidence for every product path.');
  const documented = new Set();
  for (const path of evidence) {
    const current = byPath.get(path);
    requireCondition(current, `Missing validated evidence for ${path}.`);
    current.files.forEach(file => documented.add(file));
  }
  requireCondition(product.length === documented.size && product.every(path => documented.has(path)),
    `Evidence must list the exact changed product paths. Found: ${product.join(', ')}`);
}

function existingTestFiles(catalog) {
  return catalog.slices.flatMap(({ id, checks }) => checks.map(check => tests[check](id)))
    .filter(path => existsSync(resolve(root, path)) && statSync(resolve(root, path)).isFile() &&
      statSync(resolve(root, path)).size > 0);
}

export function loadDelivery() {
  const catalog = readJSON('delivery/slices.json');
  const dir = resolve(root, evidencePrefix);
  const paths = existsSync(dir) ? readdirSync(dir).sort().map(name => evidencePrefix + name) : [];
  const data = paths.map(path => ({ path, record: readJSON(path) }));
  return validateEvidence(data, catalog, existingTestFiles(catalog));
}

function git(args) {
  const result = spawnSync('git', args, { cwd: root, encoding: 'utf8', maxBuffer: 8 * 1024 * 1024 });
  requireCondition(result.status === 0, result.stderr?.trim() || result.error?.message || 'Git command failed.');
  return result.stdout;
}

function verifyDiff(base, head, byPath, batch) {
  requireCondition(/^[a-f0-9]{40}$/.test(base || '') && !/^0+$/.test(base),
    'Supply a nonzero 40-character base commit.');
  requireCondition(/^[a-f0-9]{40}$/.test(head || ''), 'Supply a 40-character tested commit.');
  const changed = git(['diff', '--name-only', '--no-renames', '-z', base, head]).split('\0').filter(Boolean);
  const evidence = changed.filter(path => path.startsWith(evidencePrefix));
  const added = git(['diff', '--name-only', '--diff-filter=A', '--no-renames', '-z', base, head])
    .split('\0').filter(Boolean);
  requireCondition(evidence.every(path => added.includes(path)), 'Delivery evidence is append-only.');
  verifyChangedFiles(changed, byPath, path => existsSync(resolve(root, path)), batch);
}

function main() {
  const [command = 'verify', first, second, mode] = process.argv.slice(2);
  const { implemented, byPath } = loadDelivery();
  if (command === 'db-required') {
    const required = [...implemented.values()].some(entry => entry.checks.includes('database'));
    requireCondition(!required || existsSync(resolve(root, 'supabase/config.jsonc')),
      'Implemented database slices require a local Supabase config.');
    console.log(required);
    return;
  }
  if (command === 'verify-diff') {
    requireCondition(mode === undefined || mode === '--batch', 'Unknown diff verification mode.');
    verifyDiff(first, second, byPath, mode === '--batch');
  }
  else if (command === 'score') {
    const result = byPath.get(first);
    requireCondition(result, 'Supply a path under delivery/evidence/.');
    console.log(`${result.slice}: ${result.score}/10 (recorded feasibility, separate from test results).`);
    return;
  } else if (['run-node', 'run-unit', 'run-ai'].includes(command)) {
    requireCondition(!first || implemented.has(first), `Slice ${first} has no completed delivery evidence.`);
    const selected = first ? [implemented.get(first)] : [...implemented.values()];
    const kinds = { 'run-node': ['unit', 'ai'], 'run-unit': ['unit'], 'run-ai': ['ai'] }[command];
    const paths = selected.flatMap(({ id, checks }) =>
      checks.filter(check => kinds.includes(check)).map(check => tests[check](id)));
    for (const path of paths) {
      const result = spawnSync(process.execPath, ['--test', '--test-reporter=tap', path], {
        cwd: root, encoding: 'utf8', maxBuffer: 8 * 1024 * 1024,
      });
      if (result.stdout) console.log(result.stdout.trimEnd());
      if (result.stderr) console.error(result.stderr.trimEnd());
      requireCondition(result.status === 0 && /^# pass [1-9]\d*$/m.test(result.stdout || ''),
        `${path} must run at least one passing test.`);
    }
  } else requireCondition(command === 'verify', `Unknown command: ${command}.`);
  console.log(`Validated delivery evidence for ${implemented.size} implemented slices.`);
}

if (process.argv[1] && relative(root, resolve(process.argv[1])).replaceAll('\\', '/') === 'scripts/ci/slices.mjs') {
  try {
    main();
  } catch (error) {
    console.error(error.message);
    process.exitCode = 1;
  }
}
