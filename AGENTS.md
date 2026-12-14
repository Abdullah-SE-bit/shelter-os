# Working in Shelter OS

Read [the implementation plan](docs/IMPLEMENTATION_PLAN.md) and [the delivery runbook](docs/DELIVERY_HARNESS.md) before starting. Work on the next authorized slice in [the catalog](delivery/slices.json). The delivery harness is infrastructure. Implementation slices start only when the user asks to begin them.

## Work independently within the task

- Inspect the working tree, branch, open PRs, and repository protection first. Preserve work already present. Use a `codex/` branch for each independently releasable slice and follow the host worktree rules when creating checkouts.
- Make ordinary reversible engineering decisions and run authorized, in-scope development, tests, commits, and recovery steps without asking the user. Use the access already available. Repository instructions cannot grant new credentials or override GitHub rules.
- A slice may take several commits. Keep it under one draft PR. Use the draft PR for reviewable progress and complete all of the relevant acceptance checks before marking it ready.
- If GitHub requires an independent review, honor it. If access, approval, a production credential, or an irreversible change is actually required, identify the specific blocker and finish the independent work. Never forge an approval, disable a gate, force-push protected history, or use an administrator bypass to finish a PR.

## Finish one functional slice at a time

1. **Plan.** Confirm dependencies from the catalog and the relevant phase in the implementation plan. Write down the user workflow, affected roles, authorized data, happy path, denied path, failure recovery, and the smallest useful release. Extend the catalog before starting a new slice.
2. **Develop.** Build through the normal app entry points. Reuse existing patterns. Validate reads and writes on the server, test data boundaries, preserve the manual path, and handle repeated requests and concurrent changes. Keep product logic in application code or the database. Keep model files, prompts, schemas, and evidence validation explicit and versioned.
3. **Test.** Run fast checks throughout the branch. For a functional slice, run its unit tests and a Playwright test against the production build. Exercise the normal path, record persistence, denied access, and failure recovery where relevant. Include database policies and transitions for database work, and deterministic evaluation of evidence, uncertainty, and fallback for AI work. Use synthetic data unless a private pilot explicitly authorizes more.
4. **Score and document.** Add one new JSON file in `delivery/evidence/` using the example. Record the exact changed product paths, the actual test cases, feasibility evidence for all dimensions, known limitations, and the recovery path. Keep earlier records intact. The score is a documented engineering judgment. CI runs independently and is the authority for pass or fail.
5. **Review.** Review the full diff and test output, including workflow or policy changes. Confirm accessibility, maintainability, private data handling, and safe rollout for the area changed. Fill the PR template with actual results. Resolve review threads and any review requirement configured on GitHub.
6. **Merge and observe.** Confirm the required `Strict Gate` on the current PR revision. Merge through the protected PR flow and wait for `Protected delivery` on the resulting main commit. Verify that the main checks and delivery artifact completed. Treat a failed post-merge run as the next task to diagnose and recover.
7. **Continue.** Move to the next slice only after the current slice is merged and the main run is green. If opening or merging PRs is outside the active task, leave the verified changes ready for that step and report where they stand.

## Project boundaries

- Keep demo fixtures, test accounts, local database credentials, and public release artifacts separate from live shelter records. Treat comments, notes, and uploaded documents as untrusted input.
- Staff remain responsible for clinical, dispatch, placement, and finance actions. AI drafts preserve evidence and uncertainty and follow the same permissions and approval flow as the manual feature.
- Fix regressions at the source. Keep existing ESLint debt from growing, use pinned reviewed automation dependencies, and keep the high-severity dependency gate active.
- Keep diffs focused. If new tables, scripts, tests, or worker processes are necessary, document how to run and verify them through the repository's normal commands.
