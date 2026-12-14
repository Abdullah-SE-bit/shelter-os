# Shelter OS delivery harness

Use this runbook with the [implementation plan](IMPLEMENTATION_PLAN.md) and the [agent instructions](../AGENTS.md). The harness supports several commits per functional slice and checks the finished slice before and after merge.

## Repository layout

| Path | Purpose |
| --- | --- |
| `.github/workflows/` | Fast branch checks, the protected PR and main gate, and a post-merge demo package |
| `.github/rulesets/main.json` | Importable GitHub branch rules for `main` |
| `delivery/slices.json` | Planned functional slices, dependencies, and required test types |
| `delivery/evidence/` | One new reviewed evidence record for each product PR, created as slices land |
| `scripts/ci/` | Local checks, lint baseline, evidence checks, test database setup, and packaging |
| `scripts/delivery/github.mjs` | GitHub policy verification, bootstrap, draft PR, guarded merge, and post-merge watch |
| `frontend/tests/e2e/` | Browser smoke tests and workspace scenarios |
| `frontend/tests/slices/`, `supabase/tests/`, `evals/` | Slice unit tests, database policy and transition checks, and AI evaluations, added with the corresponding features |

## The three delivery stages

| Where | What runs |
| --- | --- |
| Feature branch push | Locked npm install, delivery harness tests, lint against the checked-in baseline, and active unit and deterministic AI tests |
| PR to `main` and merge queue candidate | The stable **Strict Gate** checks the integrated revision, validates changed paths against the delivery evidence, scans Git history for secrets, audits dependencies, validates workflow syntax, runs active database and AI checks, builds Next.js, and runs Playwright on Chromium, Firefox, and mobile Chromium. GitHub dependency review also runs on PRs. |
| Every push to protected `main` | The same **Strict Gate** runs again. After it passes, **Delivery Artifact** builds and smoke-tests the synthetic public demo in a clean job, packages the runtime, and uploads it with a SHA-256 checksum and a commit manifest. |

Main jobs are queued independently by commit. An updated PR cancels its superseded PR run. Main protection requires a PR, successful GitHub Actions status from **Strict Gate**, a current base, and resolved review threads. It disallows force pushes and deletion and has no bypass actors. Workflows use read-only repository access, pinned action SHAs, disabled persisted checkout credentials, and no production secrets. There are no path filters for protected checks, so documentation and infrastructure PRs still report a required check.

The checked-in ruleset is designed for a solo maintainer workflow, with GitHub-owned status enforcement and zero required human approvals. CODEOWNERS identifies changes to the delivery controls and requests a review through GitHub. Teams can add independent approval or required code-owner review in their repository policy when another eligible reviewer exists. An account with repository administration rights can still edit repository rules. Record and review any changes to those rules.

## Run checks locally

Install the Node version in [`.node-version`](../.node-version). Run the following once in a new checkout.

```sh
cd frontend
npm ci
npx playwright install --only-shell chromium firefox
cd ..
node scripts/ci/local.mjs fast
```

For a complete local pass, commit the slice and its evidence on the working branch, fetch main, and use the exact base. Install `actionlint` 1.7.12 and Gitleaks 8.30.1 on the local PATH to run the same scanners as CI. On Linux, Playwright also needs its browser system dependencies. When the first database slice lands, use a dedicated local Supabase project and start and reset the local instances from the repository root before running the strict command.

```sh
git fetch origin main
node scripts/ci/local.mjs strict "$(git merge-base HEAD origin/main)"
```

Use the GitHub PR result for dependency review and the integrated merge revision. To run only the browser checks after building, run `npm run test:e2e` from `frontend/`. The smoke tests exercise demo sign-in, keyboard consent, four role homes, reload persistence, and HTTP responses for the existing demo routes. They do not establish workspace authorization. That gets its own tests when identity is implemented.

To rerun one completed slice’s unit and AI checks, use `node scripts/ci/slices.mjs run-node <slice>`. Use the full browser run for the strict gate. To debug a single slice in Playwright, use its spec path and `--project=workspace-chromium --reporter=list` after its evidence and database setup are present.

The lint baseline records existing warnings and errors by file and finding. Any new finding fails the check. An existing baseline can shrink on a PR. Fix an unrelated legacy finding in a separate focused change and remove the corresponding baseline entry only after the fix. High and critical npm advisory results fail the gate. The harness setup updated affected dependencies within the current Next.js and Zod major versions to make the initial audit pass.

## Deliver a functional slice

1. Choose one ID from `delivery/slices.json` and confirm its dependencies. Branch from current `main`. If the workflow needs to split further, add a named slice and its dependencies before marking it complete. Each independently mergeable slice has a usable entry point and its own verification. Optional AI slices also need the pilot comparison described in Phase 8 of the implementation plan.
2. Work in as many commits as needed. Add unit and browser coverage at `frontend/tests/slices/<slice>.test.mjs` and `frontend/tests/e2e/slices/<slice>.spec.mjs`. Include both the successful flow and a denied or failure path when relevant. The strict Playwright run requires at least one passing workspace browser case for each implemented slice.
3. For a database slice, include `supabase/tests/<slice>.test.sql`, the required migrations, local `supabase/config.toml`, and the synthetic fixtures your tests need. The workflow starts a disposable local project, resets it, and runs pgTAP. Verify direct data access, workspace boundaries, invalid state transitions, and atomic audit history as applicable.
4. For an AI slice, include `evals/<slice>.test.mjs` with deterministic cases. Cover unsupported facts, missing or stale evidence, permission changes, and recovery through the manual flow. Model experiments that call a live provider belong in a separately authorized run. Playwright uses `SHELTER_OS_AI_PROVIDER=test` with `SHELTER_OS_TEST_RUN=1` for workspace tests. The adapter must support this combination with synthetic responses and reject the test provider in live workspaces.
5. Copy [the evidence example](../delivery/evidence.example.json) to `delivery/evidence/<slice>--<change>.json`. Use `implementation` for the first completed slice and `maintenance` for follow-ups. Enter the exact changed paths under `frontend/src/`, `frontend/public/`, `frontend/next.config.mjs`, and runtime Supabase files where applicable. List renamed product files as the old and new paths. Evidence is append-only. Use actual scenarios and record a rollback or flag-off path.
6. Run the gate and review the diff. Open a draft PR to `main`. Fill the [PR template](../.github/pull_request_template.md) with actual results, risks, and limitations. Mark the PR ready only when the slice works through its normal entry points.
7. Confirm the required checks and the current PR head. Merge using the guarded helper below, then verify main delivery for the merged commit. Investigate and recover a failed main run before starting the next slice.

### Feasibility rubric

Rate **workflow fit, data readiness, implementation, verification, and operational safety** out of two each. A zero means blocked or no evidence. A one means feasible with a known limitation and a mitigation. A two means verified for the proposed scope. Supply specific evidence for each score. The default gate requires **8/10**, with **2/2 in verification and operational safety**. Run the score command on your new evidence file.

```sh
node scripts/ci/slices.mjs score delivery/evidence/<slice>--<change>.json
```

An agent or reviewer supplies the judgments. The script verifies the record, score, changed paths, and required test locations. CI independently executes the checks and can block the PR regardless of the recorded score. A synthetic evaluation demonstrates behavior under test. A pilot is required to claim measured savings or shelter outcomes.

## GitHub setup and merge commands

On the initial checkout, the remote default is `redesign/shelter-os-ui`, and `main` does not exist. The documented app baseline is `0614bc83ff97d2d0a22e32251ee46823c304a25c`. An authorized maintainer can create `main` from that reviewed baseline and install the ruleset before the first harness PR. Confirm repository ownership and that the baseline is still the correct starting point. This operation leaves the default branch setting in place. The commands with `--apply` change GitHub state.

```sh
node scripts/delivery/github.mjs status
node scripts/delivery/github.mjs bootstrap 0614bc83ff97d2d0a22e32251ee46823c304a25c --apply
node scripts/delivery/github.mjs status
```

If `main` already exists, use `node scripts/delivery/github.mjs apply-policy --apply`. The helper checks whether the named ruleset already matches. It reports drift for review instead of overwriting existing protection. Enable squash merges for the repository. Verify Actions and the public dependency graph are available. Open the harness PR against `main` and inspect the first GitHub run. Change the default branch through repository settings once the harness is on `main` if the maintainer wants `main` as the default target.

For normal approved delivery, push the feature branch and use the following commands. The body file should contain the completed PR template. The merge helper verifies the configured ruleset and the current required statuses before submitting the exact PR revision. GitHub still makes the final merge decision.

```sh
git push -u origin HEAD
node scripts/delivery/github.mjs pr "Complete the shelter handoff" /path/to/pr-body.md --apply
gh pr ready <pr-number>
node scripts/delivery/github.mjs merge <pr-number> --apply
gh pr view <pr-number> --json state,mergeCommit
node scripts/delivery/github.mjs watch-main <merged-commit-sha>
```

The optional GitHub merge queue uses the same status name and `merge_group` event. When a team enables it, follow that queue’s protection policy. The helper submits a PR to the queue without using an administrator bypass. Watch the resulting main commit after the queue merges it.

## Release artifact and recovery

The post-merge job publishes a versioned demo tarball, `SHA256SUMS`, and `release.json`. It excludes the build cache and private environment files. Extract it into an empty directory using the same operating system and Node major version as the build. Verify the supplied hash, run `npm ci --omit=dev`, and start with `npm run start`. Use the commit in the manifest to trace the bundle to the main checks.

This repository currently has no approved production deployment target. The workflow delivers a reviewed artifact for each successful main commit. A future hosting workflow should consume a verified artifact through a protected environment with its own credentials and preflight checks. Use a separate workspace build for private shelter data and disable any host-side automatic deploy that bypasses the required GitHub gate.

If main is red, first identify whether build, browser, authorization, dependency, or packaging checks failed. Restore the prior known-good deployment where applicable. Make the repair or revert through a protected PR. Apply database recovery through reviewed forward migrations or proven backups. Keep previously approved records and histories intact.

### References

- [GitHub ruleset rules](https://docs.github.com/en/repositories/configuring-branches-and-merges-in-your-repository/managing-rulesets/available-rules-for-rulesets) · [Rulesets API](https://docs.github.com/en/rest/repos/rules) · [Merge queue](https://docs.github.com/en/repositories/configuring-branches-and-merges-in-your-repository/configuring-pull-request-merges/managing-a-merge-queue)
- [GitHub Actions secure use](https://docs.github.com/en/actions/reference/security/secure-use) · [Dependency review](https://docs.github.com/en/code-security/concepts/supply-chain-security/dependency-review) · [Playwright CI](https://playwright.dev/docs/ci)
