import { existsSync, readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { spawnSync } from 'node:child_process';
import { setTimeout } from 'node:timers/promises';
import { root } from '../ci/slices.mjs';

function run(program, args, { input, capture = true } = {}) {
  const result = spawnSync(program, args, {
    cwd: root,
    input,
    encoding: 'utf8',
    stdio: capture ? ['pipe', 'pipe', 'pipe'] : 'inherit',
  });
  if (result.status !== 0) throw new Error(result.stderr?.trim() || result.error?.message ||
    `${program} ${args[0]} exited with ${result.status}.`);
  return result.stdout?.trim();
}

function check(condition, message) {
  if (!condition) throw new Error(message);
}

const git = (...args) => run('git', args);
const sha = /^[a-f0-9]{40}$/;
const prNumber = /^[1-9]\d*$/;
const ruleset = JSON.parse(readFileSync(resolve(root, '.github/rulesets/main.json'), 'utf8'));

function getRepo() {
  const origin = git('config', '--get', 'remote.origin.url');
  const name = origin.match(/^(?:https:\/\/github\.com\/|git@github\.com:)([\w.-]+\/[\w.-]+?)(?:\.git)?$/)?.[1];
  check(name, 'The origin remote must identify a GitHub repository.');
  return name;
}

function asExpected(actual, expected) {
  if (expected === null || typeof expected !== 'object') return actual === expected;
  if (Array.isArray(expected)) {
    return Array.isArray(actual) && actual.length === expected.length &&
      expected.every((value, index) => asExpected(actual[index], value));
  }
  return actual && Object.entries(expected).every(([key, value]) => asExpected(actual[key], value));
}

async function main() {
  const [command = 'status', ...args] = process.argv.slice(2);
  const repo = getRepo();
  const endpoint = `repos/${repo}`;
  const gh = (args, options) => run('gh', args, options);
  const api = (route, { method = 'GET', data } = {}) => JSON.parse(gh([
    'api', '-X', method, route, ...(data ? ['--input', '-'] : []),
  ], data ? { input: JSON.stringify(data) } : undefined));
  const metadata = () => api(endpoint);
  function findMain() {
    try {
      return api(`${endpoint}/branches/main`).name === 'main';
    } catch (error) {
      if (/HTTP 404/.test(error.message)) return false;
      throw error;
    }
  }
  const getRuleset = () => {
    const matches = api(`${endpoint}/rulesets?includes_parents=false&per_page=100`)
      .filter(({ name }) => name === ruleset.name);
    check(matches.length <= 1, 'Several rulesets share the Shelter OS policy name.');
    return matches[0] ? api(`${endpoint}/rulesets/${matches[0].id}`) : null;
  };
  function verifyPolicy() {
    const actual = getRuleset();
    check(actual && asExpected(actual, ruleset), 'The Shelter OS main ruleset is absent or has drifted.');
    console.log(`Verified ${actual.name} on ${repo}.`);
  }
  function applyPolicy() {
    check(findMain(), 'Create main from the agreed baseline before applying protection.');
    const old = getRuleset();
    if (old) {
      check(asExpected(old, ruleset), 'An existing ruleset differs. Review the drift before changing protection.');
    } else {
      api(`${endpoint}/rulesets`, { method: 'POST', data: ruleset });
    }
    verifyPolicy();
  }

  if (command === 'status') {
    check(args.length === 0, 'Usage: status');
    console.log(`Repository ${repo}. Default branch: ${metadata().default_branch}.`);
    check(findMain(), 'The remote has no main branch yet.');
    verifyPolicy();
  } else if (command === 'bootstrap') {
    const [base, approval] = args;
    check(args.length === 2 && sha.test(base || '') && approval === '--apply',
      'Usage: bootstrap <agreed-base-sha> --apply');
    if (!findMain()) {
      const branch = encodeURIComponent(metadata().default_branch);
      const comparison = api(`${endpoint}/compare/${base}...${branch}`);
      check(['identical', 'ahead'].includes(comparison.status), 'The proposed main baseline is outside the default branch history.');
      api(`${endpoint}/git/refs`, { method: 'POST', data: { ref: 'refs/heads/main', sha: base } });
      console.log(`Created main at ${base}. The default branch setting is unchanged.`);
    }
    applyPolicy();
  } else if (command === 'apply-policy') {
    check(args.length === 1 && args[0] === '--apply', 'Usage: apply-policy --apply');
    applyPolicy();
  } else if (command === 'pr') {
    const [title, body, approval] = args;
    check(args.length === 3 && title?.trim() && body && existsSync(resolve(root, body)) &&
      approval === '--apply', 'Usage: pr <title> <body-file> --apply');
    verifyPolicy();
    const branch = git('branch', '--show-current');
    check(branch.startsWith('codex/'), 'Use a codex/ feature branch for an agent PR.');
    check(!git('status', '--porcelain'), 'Commit the reviewed feature and evidence before opening the PR.');
    gh(['pr', 'create', '--repo', repo, '--base', 'main', '--head', branch, '--draft', '--title', title,
      '--body-file', resolve(root, body)], { capture: false });
  } else if (command === 'merge') {
    const [number, approval] = args;
    check(args.length === 2 && prNumber.test(number || '') && approval === '--apply', 'Usage: merge <pr-number> --apply');
    verifyPolicy();
    const pr = JSON.parse(gh(['pr', 'view', number, '--repo', repo, '--json', 'baseRefName,headRefOid,isDraft,state']));
    check(pr.baseRefName === 'main' && pr.state === 'OPEN' && !pr.isDraft && sha.test(pr.headRefOid),
      'Only open, ready PRs targeting main can merge.');
    gh(['pr', 'checks', number, '--repo', repo, '--required'], { capture: false });
    const active = api(`${endpoint}/rules/branches/main`);
    const strategy = active.some(rule => rule.type === 'merge_queue') ? [] : ['--squash'];
    gh(['pr', 'merge', number, '--repo', repo, '--match-head-commit', pr.headRefOid, ...strategy], { capture: false });
  } else if (command === 'watch-main') {
    const [commit] = args;
    check(args.length === 1 && sha.test(commit || ''), 'Usage: watch-main <merged-commit-sha>');
    for (let attempt = 0; attempt < 30; attempt++) {
      const list = JSON.parse(gh(['run', 'list', '--repo', repo, '--workflow', 'quality.yml',
        '--branch', 'main', '--event', 'push', '--commit', commit, '--json', 'databaseId,headSha', '--limit', '5']));
      const found = list.find(entry => entry.headSha === commit);
      if (found) {
        gh(['run', 'watch', String(found.databaseId), '--repo', repo, '--exit-status'], { capture: false });
        return;
      }
      await setTimeout(5_000);
    }
    throw new Error('No post-merge delivery workflow appeared for that commit.');
  } else {
    throw new Error('Commands: status, bootstrap, apply-policy, pr, merge, watch-main.');
  }
}

try {
  await main();
} catch (error) {
  console.error(error.message);
  process.exitCode = 1;
}
