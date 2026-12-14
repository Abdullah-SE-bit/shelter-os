## Workflow and scope

- Slice and implementation plan phase
- User or staff outcome
- Before and after behavior
- Delivery evidence path and recorded feasibility score

## Verification

- [ ] Fast checks passed on the latest commit
- [ ] Playwright exercised the user workflow against a production build
- [ ] Applicable unit, database, AI evaluation, and permission checks passed
- [ ] Failure and retry behavior were exercised where applicable
- [ ] Accessibility and privacy were reviewed for the affected screens

List the commands and results. Identify checks that do not apply and why. Include screen captures when they help review the change and use synthetic data.

## Release and recovery

- Permissions, privacy, or data changes
- Migrations, flags, or deployment dependencies
- How to disable or recover the feature
- Remaining limitations or pilot assumptions

## Merge

- [ ] Required checks passed for the current PR revision
- [ ] Review threads and repository review requirements are resolved
- [ ] Post-merge main delivery run will be checked by the author
