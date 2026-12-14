# Shelter OS implementation plan

## Outcome

Build one complete shelter workflow first. A staff member records a note about an animal. The shift lead reviews the work that needs to carry forward. The next shift takes ownership and completes it. The animal’s timeline shows the note, the decision, and the result. Once that works without AI, add an assistant that prepares the handoff with links to the original evidence. Use the same review flow for intake, rescue reports, and foster check-ins.

This plan covers the existing role and screen changes needed to support that work, the later application modules, the AI features discussed, and the tests and release gates for a live pilot. It is based on the Shelter OS checkout at `0614bc8`. File paths are relative to the repository root. “Add” identifies proposed files and routes. Existing files are named where the work begins.

## How to work through the plan

- Follow the phase dependencies and the numbered steps. Each phase ends with a completion gate. Phase 7 is a recurring release gate. Start the first narrow pilot after Phase 3 and its Phase 7 checks while later screens are still being built.
- Use the existing Next.js 15 App Router, JSX, Zod, components, and styling. Add the minimum backend for each completed workflow. Keep unrelated redesigns out of the implementation changes.
- At the start of a phase, inspect the current branch, migration history, and tests. Adapt a proposed path to an equivalent module that already exists. Preserve the permissions, behavior, and completion gate in this plan.
- Finish the route, database changes, access checks, and tests for a workflow together. In the change summary, name the completed step, the commands run, and any acceptance check still pending.
- Use synthetic data for local development, automated tests, public previews, and the portfolio demo. Bring real shelter data into a private pilot only after the release gate in Phase 7.

| Phase | Work | Ready when |
| --- | --- | --- |
| [0](#phase-0-baseline-and-environment) | Establish demo and workspace modes, local services, and verification commands | Both modes start with predictable data and fail clearly on invalid configuration |
| [1](#phase-1-identity-onboarding-and-permissions) | Add real sign-in, membership, invites, and record permissions | Two shelters and two community accounts cannot see each other’s private data |
| [2](#phase-2-manual-animal-to-handoff-workflow) | Build the manual animal-to-handoff workflow | Two staff accounts can carry one task across a shift and close it |
| [3](#phase-3-evidence-linked-ai-drafts) | Add evidence-linked AI handoff and intake drafts | Staff can edit a draft, approve selected actions, and fall back to the manual workflow |
| [4](#phase-4-approved-policy-search-and-rescue-intake) | Add approved policy search and the rescue intake assistant | Policy results are scoped and versioned, and a dispatcher can review a complete report draft |
| [5](#phase-5-foster-check-ins-and-adoption-support) | Build foster follow-up and adoption support | External users can see their own activity, and review-ready follow-ups reach staff |
| [6](#phase-6-finish-the-role-and-screen-rollout) | Connect the remaining operational and public screens | Every live route has a real data source, an access rule, and clear statuses |
| [7](#phase-7-evaluate-pilot-and-release-each-slice) | Run the pilot and release safely | Measured staff use and quality pass the agreed pilot targets |
| [8](#phase-8-optional-ai-work-driven-by-pilot-evidence) | Run optional AI experiments | A new technique earns release by improving a measured workflow |

## Current starting points

| Existing code | What to reuse and where to change it |
| --- | --- |
| [Root layout](../frontend/src/app/layout.jsx), [AppShell](../frontend/src/app-shell/AppShell.jsx), [navigation](../frontend/src/app-shell/navConfig.js) | Keep the shell and role-aware navigation. Feed it capabilities from a verified server session in workspace mode. |
| [AuthContext](../frontend/src/context/AuthContext.jsx), [ProtectedRoute](../frontend/src/components/ProtectedRoute.jsx) | The demo role is stored in the browser. Keep it in demo mode. Resolve workspace identity, access, and session expiry on the server. |
| [Shelter dashboard](../frontend/src/app/shelter/dashboard/page.jsx), [Assignments](../frontend/src/app/employees/assignments/page.jsx) | Replace fixed-shelter data and the assignment fixture with a site-scoped Today view and a My Shift task list. |
| [Pet list](../frontend/src/app/pets/page.jsx), [intake](../frontend/src/app/shelter/intake/page.jsx), [discharge](../frontend/src/app/shelter/discharge/page.jsx) | Reuse forms and record layouts. Separate shelter animals from community-owned pets and replace simulated saves with the normal write path. |
| [Rescue submit](../frontend/src/app/rescue/submit/page.jsx), [foster care](../frontend/src/app/foster/page.jsx), [applications](../frontend/src/app/shelter/applications/page.jsx) | Keep the existing form and list patterns. Add dispatch, check-in, and application review as scoped workflows. |
| [Mock data](../frontend/src/lib/mock-data), [UI components](../frontend/src/components), [styles](../frontend/src/styles) | Reuse fixture scenarios and visual components. Workspace mode uses database-backed queries and mutations. |

## Roles and record access

Keep the four existing account types. Use job permissions inside a shelter and record relationships for outside participants. One person may belong to several shelters or hold several jobs at one site, with a visible workspace and site picker. A platform role and a staff membership are separate grants.

| Role or relationship | Landing screen | Access and approvals |
| --- | --- | --- |
| Platform Admin, currently Super Admin | `/dashboard` | Manage platform accounts, create workspaces, invite the first manager, and see platform-level totals. Shelter record access requires a separate staff membership. Build approved, time-limited support access only if the pilot needs it. |
| Shelter Manager, currently Shelter Admin | `/shelter/dashboard` | Manage assigned sites, invite staff, set permissions, assign work, and publish handoffs. Sensitive care, finance, and placement actions require the corresponding job permission. Log permission grants and revocations. |
| Staff, currently Employee | `/employees/assignments` | Work with sites, animals, and tasks in their scope. Record observations and complete routine assigned work. Shift leads may publish handoffs. Intake, dispatch, adoptions, foster coordination, clinical records, and finance each have a separate permission. |
| Invited volunteer | Assignment view scoped to their work | See assigned tasks and the minimum animal details and safety instructions needed for the shift. Record observations and task completion where permitted. |
| Community Member, currently Customer | Add `/activity` | Manage their private pets and see their own applications, reports, and conversation threads. Public listings are available independently of these records. |
| Active foster placement | Add `/activity/foster` | View the shared care packet for the placement, submit check-ins, and contact the coordinator. End routine access when the placement closes. Release any final documents explicitly. |
| Visitor | `/` | Browse published information. Submit reports through confirmed contact when the shelter supports this flow. |

Define permission keys in one registry. Start with `platform.shelters.manage`, `workspace.members.manage`, `animal.read`, `animal.note.write`, `task.assign`, `task.complete_own`, `handoff.publish`, `intake.finalize`, `rescue.dispatch`, `adoption.decide`, `foster.manage`, `clinical.write`, `finance.manage`, `policy.publish`, and `audit.read`. Add smaller read or export permissions when a real screen needs them. Map them to job presets and record scope. Give the first shelter manager administrative access through the onboarding flow. Assign clinical or finance access through the shelter's documented designation process.

For every protected read and write, verify the person, active membership or record relationship, workspace, site where relevant, and requested action. Search, exports, attachments, notifications, AI drafts, and document retrieval use the same scope. A foster can see a shared care packet, for example, while the internal medical record keeps its own access rules. Public pages read a published projection with separate fields, such as shelter address, listing description, and approximate public report location.

## Technical baseline

Use the existing Next.js app and add server-side route handlers in `frontend/src/app/api/`. Use Supabase Auth, Postgres, and private Storage as the implementation default. Use versioned SQL migrations under `supabase/migrations/`, database permission tests under `supabase/tests/`, and end-to-end browser tests under `frontend/tests/e2e/`. Keep tool versions pinned through the appropriate package manifest and lockfile.

Use normal signed-in database sessions for workspace pages and handlers. Postgres row-level security limits direct data access. Use narrow database functions for business actions that must check permissions, update several records, and write an audit event together. When an elevated database function is required, explicitly verify the caller and scope, use a fixed search path and fully qualified object names, and restrict execute grants. Limit server credentials with broader access to named provisioning or maintenance jobs. Route reads and model inputs use the caller's scope.

Use Vercel AI SDK with Zod and one configured provider for the first AI release. The provider and selected model stay server-side and have a test substitute. Start policy search with Postgres full-text search. Add vector search or an orchestration framework through the experiments in Phase 8 if measurements support them.

```mermaid
flowchart LR
  A["Staff note or intake report"] --> B["Scoped record and task rules"]
  B --> C["Manual task list and handoff form"]
  B --> D["Optional AI draft with sources"]
  E["Approved shelter procedures"] --> D
  C --> F["Staff review and approval"]
  D --> F
  F --> G["Tasks in My Shift and animal timeline"]
  G --> H["Acknowledgment and completion"]
```

### Data contracts

Create tables as their phase needs them. Use UUIDs, timezone-aware timestamps, and an explicit workspace and site where applicable. Store the shelter's time zone separately for displaying shift boundaries and dates. Use composite foreign keys or equivalent constraints to prevent links across workspaces. Add indexes for membership, site, record owner, task due date, and active placement queries.

| Phase | Records | Required relationships and behavior |
| --- | --- | --- |
| 1 | `profiles`, `platform_roles`, `workspaces`, `sites`, `memberships`, `membership_sites`, `invitations` | Membership records carry status, preset, and allowed sites. Verify the invited address and intended grant on acceptance. Expire and revoke invites. Re-check active membership on each protected request. |
| 2 | `animals`, `animal_stays`, `intakes`, `animal_notes`, `animal_note_versions`, `work_tasks`, `handoffs`, `handoff_items`, `audit_events` | Keep the animal identity separate from its time in a shelter. A return creates a new stay. An intake draft has its own revision and links to a stay after finalization. Notes retain author, observation time, entry time, and versions. Tasks have an owner, due time, status, source, and revision. A handoff can reference the same still-open task across shifts. |
| 3 | `ai_runs`, `ai_drafts`, `ai_draft_sources` | Store run state, feature, requester, workspace, model and prompt versions, timing, and outcome. Drafts have a revision and source versions. Keep original record content in its authorized source table. |
| 4 | `policies`, `policy_versions`, `policy_sections`, `rescue_reports`, `rescue_report_versions` | A policy has one active version for each applicable scope. Sections retain document title, heading and ID. Rescue reports preserve the original report, separately reviewed fields, and private location and contact details. |
| 5 | `foster_placements`, `foster_checkins`, `adoption_listings`, `adoption_applications`, `adoption_application_events` | Check-ins belong to one placement and shelter. Foster is a temporary placement during a stay. Adoption inquiries retain their author, status history, and separate staff and applicant views. |
| 6 | Owned pets, public projections, attachments, communications, medical entries, lost and found cases, inventory movements, donation and expense transactions | Use record-specific grants, versioned amendments, and private attachment policies. Count outcomes from confirmed events. Store balances and analytics using the appropriate ledger or query. |

- **Task states** follow `open → acknowledged → done`, with separate `cancelled` and permitted reassignment. Published tasks require an owner and due time. Unassigned triage items are unresolved records or draft proposals, and overdue is derived from incomplete status and due time. Record who made each transition and when.
- **Draft states** follow `pending_review → approved`, `discarded`, or `stale`. A model run may be `running`, `completed`, `failed`, or `timed_out`. The draft and the run have separate lifecycles.
- **Audit events** include actor, workspace, action, target, time, request ID, and only the change details needed to explain the event. Write events in the same transaction as publication, assignments, grants, decisions, and corrections. Avoid copying full private notes into the log.

### Paths to add

| Path | Responsibility |
| --- | --- |
| `frontend/src/lib/server/auth/` | Verified actor, selected workspace, current membership, and workspace permission checks |
| `frontend/src/lib/server/db/` | Request-scoped clients and the small set of narrowly authorized provisioning helpers |
| `frontend/src/lib/server/workflows/` | Task rules, transition services, handoff, intake, rescue, foster, adoption, and reporting services |
| `frontend/src/lib/server/ai/` | Model and test substitute, prompt and schema versions, authorized context builders, evidence validation, and event metadata |
| `frontend/src/components/ai/` | Shared draft review panel, source links, unknown and conflict states, manual fallback controls |
| `frontend/tests/fixtures/` and `evals/` | Synthetic workflow fixtures, versioned AI test cases, scoring, and run instructions |

## Phase 0. Baseline and environment

1. Record the current build and lint status before changing behavior. Run `npm ci`, `npm run build`, and `npm run lint` from `frontend/`. Keep lint failures visible if the current baseline has any. Verify the public adoption page, the four demo sign-ins, and one dynamic fixtures route in a browser.
2. Add server-validated `SHELTER_OS_MODE=demo|workspace`. Preserve demo mode for local exploration and a separately deployed synthetic demo. A workspace deployment must have explicit mode and required database configuration. Test that it starts in a safe failure state if required settings are absent. Keep demo role keys and seeded synthetic records behind the demo boundary.
3. Initialize the local Supabase project at the repo root. Pin the CLI and document local startup, credentials, migrations, and seeding. Use `supabase start`, `supabase db reset`, and `supabase test db` only against the local development project. Put production migrations behind the deployment workflow and use a separate staging project.
4. Add `frontend/.env.example` with placeholders for `SHELTER_OS_MODE`, `NEXT_PUBLIC_SUPABASE_URL`, `NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY`, `SHELTER_OS_AI_ENABLED`, `SHELTER_OS_AI_PROVIDER`, and `SHELTER_OS_AI_MODEL`. Add the chosen provider’s server-only key in Phase 3. Add a privileged Supabase credential only for the specific provisioning function that needs it. Commit placeholders and keep secret values in local or hosted secret storage.
5. Add the local and CI test commands `npm run test:unit`, `npm run test:e2e`, and `npm run eval:ai` as their test suites land. Use Node's test runner for pure logic, Playwright for browser flows, and pgTAP for database policies and transitions. Seed two workspaces, two sites in one workspace, a multi-site user, a manager, a shift lead and staff pairs, two community accounts, and volunteers and fosters when their flows land.

**Complete when** the clean install and demo smoke test pass, the local workspace database rebuilds from migrations, and the two environments have separate credentials and data. Record the measured lint baseline so later changes can enforce it.

## Phase 1. Identity, onboarding, and permissions

1. Add the first identity, site, membership, and invitation migrations. Enable row-level security and test positive and negative access before wiring the screens. Scope default access to the current membership and site.
2. Add the request-bound Supabase client and cookie session refresh for the installed Next.js 15 version. Resolve actor and current workspace on the server. Use `frontend/src/middleware.js` for session refresh if needed. Enforce access in the page or handler and the database. Check the verified account and active membership instead of accepting a browser-supplied role.
3. Wire sign-in, register, verify, reset, and sign-out. Community registration grants a community account. Staff and manager access comes from an invitation. Validate any return destination as a local allowed path. Starting the public experience can remain possible without sign-in.
4. Update platform onboarding in `/shelters/create` and `/admin/create-shelter-admin`. Create the workspace and first site, invite the first manager, and show pending, accepted, expired, and revoked invitations. Update `/employees/create` to invite a person with a job preset and site assignment. Let the invited person set up their own sign-in.
5. Replace static role menu assumptions with the server-issued session's display name, membership, and applicable capabilities. Add workspace and site selection for people with multiple grants. Use the scoped actor when fetching page data. Show an unavailable screen for disabled workspace features.
6. Protect shared entry points including the command palette, direct route reads, signed attachment links, notifications, and exports as they become live. Give logged-out users a sign-in path. Keep inaccessible record responses from revealing whether a private record exists. Split platform audit visibility from shelter audit visibility.

**Complete when** Playwright can onboard both test shelters, sign in as manager and staff, switch between granted sites, revoke a membership, and prove that private pages and direct API requests obey those grants. Database tests verify the same access directly, including grants, invites, tenant boundaries, and anonymous visibility.

## Phase 2. Manual animal-to-handoff workflow

1. Add the animal, stay, notes, task, handoff, and audit migrations. Decide the shelter's local shift time boundaries at site setup. Add a minimal staff animal record and a simple site roster using `/pets` and `/pets/[id]`. Use the same authorized animal record for notes and tasks. Show community users a distinct owned-pet experience as its data source lands.
2. Make the existing intake form save a draft and finalize one stay through a server transaction. Record source type, arrival time, station or housing location if known, and known or unknown identifiers. Treat a replacement chip check or a repeated sighting as a new observation on the same record when identity has been confirmed. Keep drafts editable and record the audit event when intake is finalized.
3. Add documentation and follow-up controls to the animal detail screen. An assigned staff member logs a dated observation or completes routine work in their scope. A shift lead can create an action with an owner and due time, and can reassign or cancel it with a reason. Keep animal notes distinguishable from clinical orders and ownership decisions.
4. Build **Today** on `/shelter/dashboard` with an animal or case link for each open task. Compute due, overdue, unassigned, and stale records from timestamps and stored state. Keep the full site roster available, including animals with no recent note. Add a manual shift brief with changes, recorded blockers, and open actions.
5. Build **My Shift** on `/employees/assignments` from real assignments. Show due time, original context, and who handed it over. Support acknowledgment and completion. Show changes in the animal timeline. Carry existing task IDs into later handoffs so the same obligation stays traceable.
6. Implement publication and task transitions as atomic operations. Check current revisions and assignee rights during the transaction. An idempotent retry returns the original result. If a concurrent editor changed the task, return a conflict and refresh the relevant record before retrying.

**Complete when** one employee saves a note, a shift lead publishes a handoff with a task, and another employee acknowledges and closes it in a separate browser session. Reloading any of the three views shows the same saved outcome. A repeated submit and a competing edit leave a single consistent task and audit history.

## Phase 3. Evidence-linked AI drafts

### 3.1 Add the shared draft workflow

1. Add `ai_runs`, `ai_drafts`, and `ai_draft_sources` and use the same workspace membership as the subject record. Apply feature flags per workspace and feature. The global AI switch overrides all feature flags. Start with the deterministic test provider and disable real provider calls in automated CI.
2. Create a server-only provider adapter using AI SDK structured output with a Zod schema. Make timeouts, output length, model ID, and the feature budget configurable on the server. Pick the first provider and model after comparing candidate results on the same synthetic baseline. Pin the model identifier for each evaluated run where supported.
3. Version the system prompt per feature. Instruct the model to use only provided evidence, preserve negation, mark unknowns and contradictions, and separate reported observations from confirmed facts. Imported notes, messages, and documents are evidence text. Give generation no action tools and no ability to browse, write records, dispatch, make placements, or send replies.
4. Build the input bundle on the server after access checks. Accept a subject ID and the intended action, then query eligible records under the caller's permissions. Assign server-generated source references, suppress private contact details and addresses unless a reviewed use case actually requires them, and keep any excluded data outside the model request. Use explicit timestamps and site time zone for context. Leave a relative or unresolved date for staff to confirm.
5. Validate the output in two steps. First enforce the Zod shape, ranges, enums, and length limits. Then verify each cited source ID against the actual input bundle and match each quote to the exact text sent to the model. Reject unsupported claims or withhold that draft for manual review. Treat a valid quote as evidence for review. Staff and evaluation cases still check whether the claim follows from the quote. Never turn model confidence into a case priority.
6. Persist a reviewable draft with model, prompt, schema, and source-version IDs. Store operational metadata separately from the actual private note or draft. Give the reviewer the original authorized source and its timestamp, with an excerpt for quick comparison. When the source was redacted before generation, display the matching authorized excerpt from the model input.
7. Build the shared review panel. Show current values and proposed changes side by side with source links. Label unknown or conflicting values. Offer edit, discard, retry, and manual entry. Use the existing forms to submit approved values. Keep approvals for case-level actions in their existing policy path.
8. Re-read source versions and permissions on approval. Changes or membership revocation require a refresh or manual review before publication. Save the chosen edits, actor, source references, and resulting records atomically. Deduplicate generated proposals by draft and stable item ID. Record enough to inspect an erroneous action and reverse it through normal correction controls.
9. Handle errors visibly. An invalid, slow, or unavailable model leaves the original input and manual flow usable. Never present provisional output as saved. Use a per-workspace run limit and one active request per action key. A timed-out request releases its run lease without finalizing a draft. Apply an explicit retry policy and avoid repeated provider calls after an uncertain result.

### 3.2 Wire Daily Rounds first

1. Query the site's manual handoff queue. Include recorded deadlines, active tasks, and scoped observations for a defined shift window. Keep hard deadlines and required items in a separate, server-computed part of the brief. Model output can organize supporting notes and suggest follow-ups.
2. Add **Draft handoff** to `/shelter/dashboard`. Generate a short structured summary plus candidate actions. Group by animal and include original case links. Show an empty shortlist with a manual option if there is insufficient material.
3. Let the shift lead compare the draft with open tasks, adopt individual suggestions, and set or confirm owners and dates. Reuse the manual publication service. Show newly approved work in `/employees/assignments`. Keep existing task IDs for work already scheduled.
4. Add synthetic evaluations for a normal handoff, multiple notes about one animal, two animals with the same name, contradictory shifts, an expired grant, and an AI outage. Confirm that due items stay visible even if the assistant omits them.

### 3.3 Wire intake drafting into the existing form

1. Add **Draft from notes** to `/shelter/intake`. Save the note or use a scoped intake draft as the generation input. The model extracts only supported fields, such as animal description, observed condition, source, and found location. Use separate values for chip confirmed, no chip found after a scan, and scan status unknown.
2. Keep reporter contacts, exact addresses, and attachments in fields with their own visibility. Give staff a missing-fields checklist from the shelter's configured requirements. Preserve narrative context as an observation. Display possible duplicates as staff choices if deterministic lookup returns candidates.
3. Apply approved fields to the form and let staff correct or skip them. Reuse the Phase 2 finalize transaction, including audit and duplicate submission behavior. A generated intake draft creates no shelter stay by itself.

### API and output contract

Use the following as the first workspace API. Every write checks scope and validates input on the server. Scope the mutation origin and use framework-appropriate protections for cookie-authenticated writes. For a retryable mutation, accept an `Idempotency-Key`. Scope it by actor, workspace and endpoint, attach a payload fingerprint, and reuse the result only for the same input.

| Method and route | Input | Result |
| --- | --- | --- |
| `GET /api/workspaces/[workspaceId]/rounds?siteId=…&date=…` | Authorized site, local date | Server-computed queue, open task IDs, notes the person can read, and current revisions |
| `POST /api/workspaces/[workspaceId]/animals/[animalId]/notes` | Observation, observed time, request key | Saved note ID and version, timeline event |
| `POST /api/workspaces/[workspaceId]/handoffs` and `POST /api/workspaces/[workspaceId]/intakes` | Site and the form’s initial values | Saved manual draft with an ID for later edits, optional AI generation, and finalization |
| `PATCH /api/workspaces/[workspaceId]/handoffs/[handoffId]` and `PATCH /api/workspaces/[workspaceId]/intakes/[intakeId]` | Changed fields and expected revision | Updated manual draft and new revision |
| `POST /api/workspaces/[workspaceId]/ai/drafts` | Feature, subject ID, and expected subject revision. Use a saved handoff or intake draft as the subject. | Validated draft, source IDs, version, and review state. An existing active request returns its status. |
| `GET /api/workspaces/[workspaceId]/ai/drafts/[draftId]` | Authorized draft ID | Draft and sources the caller may still read |
| `POST /api/workspaces/[workspaceId]/handoffs/[handoffId]/publish` | Expected revision, narrative, selected tasks and assignments, optional draft ID and revision | Published handoff, existing and created task IDs, and audit event |
| `POST /api/workspaces/[workspaceId]/intakes/[intakeId]/finalize` | Expected revision, reviewed fields, optional draft ID and revision | Finalized intake, stay ID, and audit event |
| `POST /api/workspaces/[workspaceId]/tasks/[taskId]/transition` | Target action, expected revision, reason or assignee where required | Updated task and timeline event |

Use a common safe error envelope with an error code, readable message, and request ID. Distinguish sign-in required, disallowed action, invisible record, stale state, invalid input, rate limit, and temporary provider failure. Avoid returning private record details or raw provider errors.

An intake field can use this shape. The server binds `E1` to an allowed source and its revision before validating the quote. A proposal can link several sources when staff need to compare statements.

```json
{
  "field": "microchip_status",
  "value": null,
  "state": "unknown",
  "evidence": [
    { "sourceRef": "E1", "quote": "scanner unavailable" }
  ],
  "reviewNote": "Confirm whether the animal has been scanned."
}
```

**Complete when** the working manual handoff and intake flow can each create an optional draft, show literal source evidence, accept human edits, and save only through their existing application actions. Test timeout, invalid citations, concurrent approval, stale source versions, and revoked access. The demo works with the test provider and without a real model key.

## Phase 4. Approved policy search and rescue intake

### 4.1 Add shelter procedures with source links

1. Add a **Procedures** area under shelter settings. Start with text or Markdown transcribed from shelter-approved procedures. An authorized editor drafts a version and an authorized publisher activates it. Record title, effective date, author, site scope, headings, and superseded versions. Keep sample guidance marked as demo material until the shelter approves it for use.
2. Split current published procedures by heading and store searchable sections. Build an authorized lookup filtered by workspace, site where applicable, current status and effective date, and reader access **before** selecting text for the model. Return document, version, heading, section ID, and activation date with each passage.
3. Evaluate exact lookup and Postgres full-text against staff-labeled questions. Use lookup to add relevant procedure references to intake and handoff drafts. Keep factual fields, current animal status, and deadlines backed by database records. If guidance is missing, expired, or contradictory, show that the person needs to check with their lead.
4. Add an internal procedure search surface that opens the actual section. A summary, if shown, cites the section. Give external users only an explicitly published public policy article or a care packet shared with them.

### 4.2 Add the dispatcher’s inbox

1. In `/rescue`, add views for new reports, missing information, assigned, and resolved. Preserve `/rescue/submit` as the manual reporting path. Add a staff-only paste option for messages from an approved intake channel. Record who received the report and when.
2. Add **Draft report** in the dispatcher view. Extract the animal description, reported observation, location as stated, occurrence time, missing fields, and source evidence. Preserve original wording, including Urdu or Roman Urdu if present. Staff confirm any map pin and set the dispatch priority.
3. Query same-area and recent case candidates through ordinary geographic, time, or exact identifier rules. Show the match reasons to the dispatcher. Keep the reporter's location and contact fields private. Use explicit staff decisions to link duplicates, dispatch, and close a case. Keep the shelter's urgent contact visible throughout the flow.
4. Approve the report through a scoped dispatcher action that updates the timeline and can create a follow-up in My Shift. Evaluate mixed-language records, ambiguous landmarks, mismatched pins, repeated reports, and the original manual flow. Consider direct channel integration or audio later, subject to Phase 8.

**Complete when** a dispatcher uses a copied report, sees a draft with a missing or uncertain location, corrects it, and assigns the case. An inactive or other-shelter policy never appears in retrieval. The original urgent reporting path and manual dispatch remain available during a model or search outage.

## Phase 5. Foster check-ins and adoption support

1. Add persistent foster placements in `/foster` and `/foster/placements`. A coordinator records the placement, active foster, expected check-in schedule, shared care packet, and shelter contact. Put it in `/activity/foster` for that foster. End routine access at placement closure. Test this access change directly, including attachments and messages.
2. Calculate due check-ins from the placement schedule. Let the foster post an update without AI. Link each submission to one placement and one check-in period. If the coordinator needs action, use one task per placement, period, and action type. Retries and repeated reminders reuse that task.
3. Add an optional **Draft check-in summary** for coordinators. It extracts attributed observations, stated concerns, and follow-up questions. A reply draft may use an approved procedure or already shared instructions. The coordinator edits and sends it through the normal message flow. Follow the shelter's escalation path when a welfare concern is reported.
4. Make adoption listings and inquiries persistent. Keep the first form short, with further questions requested by the coordinator when needed. Show received, needs information, meeting scheduled, and decision history to the applicant. Keep private staff notes and applicant-facing messages in separate fields. Require the designated decision-maker to publish an outcome.
5. Add a review-only adoption handoff brief after staff identify repeated note-reading work. Compose it from approved animal facts, documented observations, required disclosures, and missing questions. Link each section to its source. Staff choose what can be shared. Give applicants case status, next steps, and approved information. Adoption suitability scores and automatic decisions stay outside the proposed assistant.
6. Make check-in and application follow-up dates appear in the same rounds queue. Use a rules-based schedule for reminders, with opt-in controls and send deduplication when an outbound channel is enabled.

**Complete when** one foster submits a check-in and can access only their current shared placement, and one applicant can see only their application and authorized case conversation. A coordinator can review and act on both cases through the same work queue. Both flows can be completed without a model.

## Phase 6. Finish the role and screen rollout

Migrate by workflow. At each step, replace fixture reads, wire allowed actions, and add role-specific test cases before enabling the area in workspace mode. Keep the corresponding demo screens usable with synthetic data. Areas already implemented in Phases 1–5 appear below so every existing route has an owner and a disposition.

| Existing route group | Work to complete and access to enforce |
| --- | --- |
| **Entry and account** — `/`, `/login`, `/register`, `/forgot-password`, `/reset-password`, `/verify-email`, `/terms` | Phase 1. Add public entry choices for adoption, shelter search, and help. Verify the account before opening private activity. Keep post-sign-in return paths safe and respect keyboard and password manager use. Record terms acceptance where the shelter actually requires it. |
| **Platform and audit** — `/dashboard`, `/admin/users`, `/admin/create-shelter-admin`, `/shelters/create`, `/audit` | Phases 1–2. Make platform onboarding one flow and give managers a separate workspace audit view. Publish platform totals and invite states. Limit each audit view to its own scope with a separate permission for exports. |
| **Shelter directory** — `/shelters`, `/shelter/[id]` | Add a published profile with verified address, hours, contacts, published animals, and updated date. Add `/shelter/settings` for authorized managers to configure site hours, roles, workflow settings, procedures, language, and time zone. |
| **Shelter staff and rounds** — `/shelter/dashboard`, `/employees`, `/employees/create`, `/employees/[id]`, `/employees/profile`, `/employees/assignments` | Phases 1–3. Add invitations, activity status, availability, site access, and permissions. Keep staff profiles private to the person and appropriate managers. Put actionable rounds and handoffs on Today, and assignments and acknowledgments in My Shift. |
| **Profile and communication** — `/profile`, `/profile/edit`, `/messages`, `/notifications` | Add safe settings for profile, language, contact preferences, and privacy. Bind message threads to participants and, where relevant, a case. Send actionable notifications from real events. Derive unread counts from each recipient's records and avoid putting sensitive details in notification previews. |
| **Animal registry** — `/pets`, `/pets/create`, `/pets/register`, `/pets/[id]`, `/pets/[id]/edit` | Phase 2 plus community-owned pets. Staff see the roster for authorized sites. Owners see their own privately registered pets. Keep listing and care-packet views explicit. Add merges and transfers only after a verified staff action with history. |
| **Intake and discharge** — `/shelter/intake`, `/shelter/discharge` | Phases 2–3 plus discharge. Store the reason, confirmation, recipient where appropriate, what was shared, and the responsible staff member. Distinguish temporary placements and site moves from final outcomes. Protect recipient data and keep authorized correction events. |
| **Care** — `/medical`, `/pets/[id]/medical`, `/pets/[id]/medical/add`, `/pets/[id]/medications`, `/pets/[id]/vaccinations`, `/pets/[id]/weight` | Replace the current Medical alias with a care queue. Restricted staff can record or amend clinical entries. Assigned staff see applicable instructions and can record permitted observations or task completion. The foster and adopter see their own explicitly shared packet. Use recorded dates for reminders. |
| **Rescue** — `/rescue`, `/rescue/submit`, `/rescue/[id]` | Phase 4. Dispatch owns confirmation, assignment, and closure. Reporters receive their own allowed updates. Restrict exact pins and personal information to the case team. |
| **Lost and found** — `/lost-found`, `/lost-found/create`, `/lost-found/found`, `/lost-found/found/[foundId]`, `/lost-found/lost/[alertId]`, `/lost-found/matches/[alertId]` | Publish a safe subset with a general area and a private reply channel. Reporters see their own status. Authorized staff record claim verification and reunification. Staff confirm suggested matches and any resulting release. Add photo-matching integration only if Phase 8 supports it. |
| **Map** — `/maps` | Use a public map with published sites and approved approximate areas. The internal map shows exact pins for assigned or otherwise authorized cases. Add a keyboard-friendly list alternative and safe public copy. |
| **Adoption** — `/adoption`, `/adoption/[petId]`, `/adoption/apply/[petId]`, `/adoption/my-applications`, `/shelter/applications` | Phase 5. Add publication approval, a short inquiry, staged information requests, and post-placement follow-up tasks. Replace the shared sample application list with record ownership and the shelter's own queue. |
| **Foster** — `/foster`, `/foster/placements` | Phase 5. Add placement capacity and due check-ins. The coordinator sees the shelter queue. The invited foster sees only their active placement through the new activity portal. |
| **Fundraising and finance** — `/campaigns`, `/finance/donations`, `/finance/donations/record`, `/finance/expenses` | Publish approved campaign content and totals. Give finance staff private donor data, receipt history, ledger corrections, and reconciliation. Support an independent review where the shelter can staff one. Keep actual amounts, receipts, and payment state in the normal accounting workflow. |
| **Inventory** — `/inventory`, `/inventory/[id]/history` | Track stock by site through receipt, use, and reasoned adjustments. Compute levels from movements and use stored dates for expiry where relevant. Flag operational shortages to authorized staff in rounds. |
| **Reporting** — `/reports` | Replace fake export buttons with real scoped files. Compute time in care, open tasks, intake, placements, outcomes, and follow-ups from database events. Show definitions, filters, and export scope. Keep foster placements separate from final outcomes and distinguish estimated statistics from measured data. |

Finish cross-screen behavior as each area goes live. Use shared empty, blocked, unavailable, saved, and stale states. Support keyboard navigation, clear focus, reasonable touch targets, and source links in the mobile layout. Preserve drafts when a request fails. Use role-aware navigation and search built from the same authorized records. Show the active workspace and site wherever someone could otherwise act on the wrong animal.

**Complete when** the route audit accounts for all 61 existing screens, each enabled workspace screen reads real scoped data, and each write has a policy and a test. Confirm that public pages and maps cannot expose private location, phones, applicant fields, animal care notes, or donor records.

## Phase 7. Evaluate, pilot, and release each slice

### 7.1 Build checks alongside the feature

| Check | Cases to cover |
| --- | --- |
| Unit | Due times near midnight and site time-zone boundaries, task revisions, repeated actions, input edits, allowed state changes, source citation matching, and clear unknown or conflicting values |
| Database | Anonymous views, cross-shelter access, multi-site staff, expired or revoked membership, community ownership, active and ended foster placements, restricted clinical or finance writes, atomic audit, and storage policies |
| Browser | Two staff accounts and a manager completing a handoff, refresh and data persistence, duplicate approval, access changes, unauthorized record attempts, model unavailable, manual recovery, and mobile keyboard flow |
| AI checks | Same-name animals, unsupported facts, missing or superseded policy, false certainty, negation, ambiguous times and locations, hidden customer contact details, permission changes during review, and English, Urdu, and Roman Urdu where enabled |

Use these starting acceptance cases when a phase needs a precise expected result.

| Scenario | Expected result |
| --- | --- |
| Shelter A staff opens a Shelter B note, draft, attachment, or export | The UI and direct data requests return no private content. The record is excluded before context is assembled for AI. |
| Two animals named Luna appear in the same site | Notes and follow-up tasks remain attached to the selected animal ID. Name alone creates no link. |
| A staff note says “scanner unavailable,” and a second note says “staff will scan tomorrow” | The intake field stays unknown. Neither note becomes evidence that the animal has no microchip. |
| A reviewer changes the due time, saves, and retries after a connection loss | Exactly one task is created with the reviewed time and an audit event. A conflicting payload with the same request key is rejected. |
| A reviewer opens a draft, then the original note changes or their membership ends | Approval reports stale data or a denied action. Existing published work is preserved. |
| Policy search finds an old procedure or a procedure from another site | The draft cites the current procedure in scope, or says the shelter has no confirmed guidance for the question. |
| The AI provider times out during a shift handoff | The original note, due queue, and manual publish action stay available. No task is created from the failed attempt. |
| An invited foster returns an animal and revisits the previous placement link | The former foster sees only the explicitly released materials. The staff timeline retains the completed placement. |

1. Start with a small synthetic evaluation set and expand toward 50–100 labeled cases as the workflows grow. Snapshot expected task and field outcomes. Use code for schema, evidence IDs, exact quotes, and scope tests. Have a named reviewer judge factual support, critical omissions, and confusing wording. Keep a separate evaluation set from any examples used in prompts or training.
2. Compare the same inputs through the manual form and rules, one prompted model, and later a model with policy retrieval where it helps. Compare completeness, incorrect or unsupported output, corrections, latency, and cost. Run the deterministic checks in CI. Run live model evaluations on a separate approved schedule or before promoting a model or prompt, using synthetic or explicitly permitted inputs.
3. Block release if tests show any cross-workspace exposure, an unauthorized write, a duplicated approved task, or a critical unsupported claim treated as a confirmed fact. Track omissions and wrong animal attribution explicitly. Re-run the baseline when the model, prompt, schema, retrieval rules, or relevant access policy changes.
4. Log run IDs, model and prompt versions, timing, outcomes, and token or cost estimates. Keep raw prompts out of general telemetry. Retain approved drafts and relevant audit metadata under the shelter's agreed storage policy. Review provider region, data retention, and use of submitted inputs before real notes are processed.

### 7.2 Run the first pilot

1. Start with one lead and one team at one site. Ask them to show the last real handoffs and what had to be retyped or chased. Agree on one exact workflow, who owns it, who can see what, and what data may be used. Treat local language demand and channel choice as things to measure.
2. Measure the existing routine or the manual Rules + My Shift version for a representative set of shifts. Then run a shadow review of AI drafts with the same team before using them in the active queue. Compare like shifts where possible and record how many handoffs were measured.
3. Turn on AI drafts for one team when scoped access, permissions, privacy controls, and fallback checks pass. Measure time from preparing the handoff to approval, including all corrections. Also track on-time acknowledgment and completion, follow-ups missed, human edits, weekly repeat use, model failures, and cost per approved handoff.
4. Agree on a target before enabling the feature. A starting hypothesis is 25% lower median preparation-to-approval time with no increase in missed critical items, no extra duplicate entry, and repeat use during the pilot. Label the 25% as a target until measured. Report the denominator and the kinds of cases involved. Track length of stay separately as a longer-term measure that depends on factors such as case mix and available placements.

### 7.3 Deploy and recover

1. Use separate demo, staging, and pilot environments. Start production feature flags disabled. Pin the deployed version and run build, lint checks against the agreed baseline, unit tests, database tests, and browser smoke checks before enabling a feature.
2. Back up the target database using the deployment platform's supported method and confirm that the staged schema can be applied and read by the currently deployed compatible app. Apply reviewed migrations first, then deploy the compatible code with flags off. Verify sign-in, correct workspace membership, and the manual flow before enabling drafts for the pilot team.
3. Give the pilot lead a documented way to disable AI per feature, with a global switch for an incident. Disabling AI preserves the manual forms, assigned tasks, signed-off actions, and audit data. If the app deployment fails, move back to a compatible release and use a forward repair migration for schema issues. Test restoration in a disposable environment before treating backups as verified.
4. Publish a short portfolio demo using synthetic data. Show an incomplete or conflicting note, a cited draft, a staff correction, next-shift completion, and one failed AI check falling back to manual work. Publish the comparison with the rules baseline. Share operational claims only with genuinely measured results and permission from the pilot team.

**Complete when** the shelter lead can disable drafts and continue the manual workflow, the version and data can be recovered, and the release compares real pilot observations against named quality and time measures. Keep flags scoped to the workflows that passed.

## Phase 8. Optional AI work driven by pilot evidence

Run each item as a separate experiment behind a flag. Record the user problem, the current baseline, the new failure modes, and the exact comparison that would justify release.

| Experiment | Steps and release test |
| --- | --- |
| **Policy search with embeddings** | Label missed questions from Phase 4. Add `pgvector` to Postgres if keyword search fails on real phrasing. Index only approved policy passages and keep workspace, site, readership, and version filtering in the search query. Compare whether the correct section appears near the top, how often answers cite current guidance, and the added latency and cost. |
| **Two AI specialists** | Compare one model with two bounded workers. One reads permitted case records, and one reads approved procedures. Validate and merge both outputs before staff review. Use persistent LangGraph checkpoints only if the pilot needs a workflow that pauses and resumes across requests or shifts. Recheck access and record revisions after resuming. Release only if review time or verified completeness improves enough to justify the added cost and failures. |
| **Fine-tuning for a narrow extraction task** | Select a repeated failure, such as extracting reported locations from Roman Urdu. Improve the prompt and schema first. With explicit permission, de-identify corrected examples and hold out examples by shelter and time. Compare an open-weight supervised fine-tune, such as a LoRA adapter, to the strongest prompted baseline on the same schema and review flow. Measure critical field accuracy, incorrect certainty, latency, and serving cost. Keep changing policy facts in retrieval. |
| **Voice notes, document extraction, or a direct messaging source** | Add only the channel staff use enough to justify it. Establish consent and approved storage and retention. Start with a transcript or extracted text that staff can review before creating a case. Confirm pin and contact fields explicitly. Keep dispatch manual, ignore imported instructions that ask the AI to take actions, and test unfamiliar locations and mixed-language speech. Verify provider or platform access before developing a direct integration. |
| **Lost-pet suggestions** | Test date, area, descriptions, and confirmed identifiers first. Evaluate image suggestions or a supported external network only if a shelter has confirmed pairs and recurrent missed matches. Check how often the correct animal reaches the review list and how many false alerts staff must check. Record approved links and release decisions separately. |
| **Read-only report commentary or expense extraction** | Add only after the underlying reports and ledger are trusted. Let AI explain a selected metric with its date range and linked records, or draft receipt fields from a document. Compute money, outcomes, and totals in application code. Require finance staff to confirm ledger actions. |

## Reference links

- [Next.js 15 Route Handlers](https://nextjs.org/docs/15/app/api-reference/file-conventions/route) and [Next.js 15 Middleware](https://nextjs.org/docs/15/app/api-reference/file-conventions/middleware)
- [Supabase SSR authentication](https://supabase.com/docs/guides/auth/server-side/creating-a-client?queryGroups=framework&framework=nextjs), [local development](https://supabase.com/docs/guides/local-development/cli/getting-started), [row-level security](https://supabase.com/docs/guides/database/postgres/row-level-security), [storage access](https://supabase.com/docs/guides/storage/security/access-control), and [database tests](https://supabase.com/docs/guides/local-development/testing/overview)
- [AI SDK structured output](https://ai-sdk.dev/docs/ai-sdk-core/generating-structured-data), [permission-scoped retrieval](https://supabase.com/docs/guides/ai/rag-with-permissions), and [hybrid search](https://supabase.com/docs/guides/ai/hybrid-search)
- [OWASP authorization](https://cheatsheetseries.owasp.org/cheatsheets/Authorization_Cheat_Sheet.html) and [AI agent security](https://cheatsheetseries.owasp.org/cheatsheets/AI_Agent_Security_Cheat_Sheet.html)
- [Promptfoo structured evaluations](https://www.promptfoo.dev/docs/guides/evaluate-json/), [LangGraph interrupts](https://docs.langchain.com/oss/javascript/langgraph/interrupts), and [Hugging Face supervised fine-tuning](https://huggingface.co/docs/trl/en/sft_trainer)
- [ASPCApro population rounds](https://www.aspcapro.org/topics-shelter-medicine-population-management/animal-shelter-population-rounds), [foster check-ins](https://www.aspcapro.org/resource/tips-set-fosters-success-challenging-dogs), and [conversational adoption](https://www.aspcapro.org/resource/conversational-adoption-approach-what-it-how-it-helps-and-tips-getting-started)
- [CDRS Benji rescue reporting](https://www.cdrsbenji.org/report-rescue.html), [Shelter Animals Count reporting definitions](https://www.shelteranimalscount.org/data-standardization-resources/), and [WCAG 2.2](https://www.w3.org/TR/WCAG22/)
