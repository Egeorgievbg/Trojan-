# Event OS — implementation and release gates

Scope: extend the existing V2 vanilla frontend, Vercel API and PostgreSQL data model. Preserve survey submissions, guest invitations, sessions, communications and existing organizer functionality. Do not publish private workbook data, participant records, credentials or invitation tokens in this public repository.

## Milestones and weighted progress

Progress is weighted by accepted deliverables; a written plan, partial implementation or unexecuted tests do not count as a passed release gate.

| Gate | Weight | Acceptance evidence |
| --- | ---: | --- |
| 01 Repository baseline / working branch / isolation design | 5 | Verified branch from baseline; documented safety boundaries and blockers |
| 02 Import model and validation | 15 | Private input mapping, reproducible dry run, stable IDs, units, reconciliation and tests |
| 03 Authenticated family hub | 10 | Existing invitation access, safe shared DTO, mobile navigation, permission tests |
| 04 Menu and recipes | 15 | Versioned plan, editable menu, per-meal recipes, coverage and calculation tests |
| 05 Shopping and contributions | 15 | Derived shopping quantities, normalized contribution units, individual purchase records, conflict tests |
| 06 Budget and settlement | 10 | Deterministic decimal/cents calculations, expenses, credits, payment reconciliation |
| 07 Tasks, inventory and program | 10 | Editable schedules, assignments, inventory and household filters |
| 08 Notifications and exports | 5 | Relevant notifications and exports from persisted state |
| 09 Integration QA and isolated preview | 10 | Passing build, API, browser and access tests; fixture-only preview; reviewed import reconciliation |
| 10 Approved production release | 5 | Explicit approval, fresh backup, migration, smoke test and rollback verification |

## Baseline and working branch

Branch `feature/event-os` created from `main` commit `a461c581dc250a77aa934cb90b32b9de4b536f5d` on 2026-12-02. Repository is public. At baseline Vercel commit status was success, but no check runs were returned. This is not a fresh local test result. Local git clone was blocked by DNS; connected Vercel project lookup returned not found. The preview target, environment separation and actual deployed revision remain unverified. No production database mutation, migration, deployment or merge was performed by this preparation task.

## Implementation constraints

- Use `public/`, `server/`, `api/index.js`, `scripts/build.mjs` and existing Node 22 test conventions. Do not reactivate legacy React/Vite.
- Existing survey data is authoritative for attendance and votes; approved operational plan is a separate versioned domain. Never rewrite historical submissions to import menu data.
- Keep existing schema compatible. Prefer additive migrations and reuse existing models where semantics match. Do not make two writable sources for the same quantity.
- Derive shopping totals server-side from recipe quantities, approved contributions and stock/purchase entries. Convert units explicitly, reject ambiguous units. Use stable IDs and idempotency keys.
- Guest routes must authenticate active household sessions, enforce ownership on writes and return only sanitized shared event data. Organizer approval for shared plan changes; individual purchase entries and task acceptance may be written by guests. Version-check mutable records and audit changes.
- Use synthetic fixtures only in source control and preview. No production credentials or personal data in public commits. Keep actual workbook and import payload private. No automatic import on build/startup.
- Before exposing any preview, confirm isolated fixture database, environment variables, authentication and cache rules. No manual deployment until isolation is established. Before production, obtain explicit approval, verify deployed target, fresh backup, migration and rollback procedure.

## Next deliverable: import model

Inspect the actual workbook locally; document sheet-to-entity mapping, distinguish inputs from formulas, normalize ingredients and recipe variants, validate meal coverage and reconcile purchase/budget totals. Implement schema and a private-input dry-run importer with synthetic fixtures and unit tests. Do not commit the workbook or generated real-data payload. Report evidence, unresolved discrepancies and the next task.

## Checkpoint — Task 03

Gate 01 accepted (5%). Gates 02 (15%) and 03 (10%) have implementation commits but remain unaccepted: actual workbook dry-run and 13 Python checks passed, 14 private member bindings verified, 12 direct projection assertions and two projection test bodies passed. Read-only production aggregate SQL returned expected counts; no staging schema present. Neon refused a new QA branch with HTTP 422 (branch limit); existing branches were not confirmed as fixture-only. GitHub Actions reported zero runs, so SQL integration, full Node suite and browser tests remain pending. No production writes, merge or deployment. See docs/event-os-family-hub.md. Next: Task 04 menu/recipe versioning, controlled activation, numeric batch/portion model, authorized proposals, and completion of the blocked integration gates before claiming 45% total.

## Task 04 checkpoint

Menu batch editing, calculation engine, proposal workflow and version activation UI/API implemented. Fourteen synthetic engine assertions passed. No activation or database migration executed. SQL transitions, full API/browser tests, numeric portion metadata and verified dietary tags remain required. Do not count Gate 04 accepted. Next: shopping ledger and contribution normalization, after resolving isolated integration blockers.

## Task 05 checkpoint

Procurement engine, supply ledger, product claims, version-bound contribution conversions and mobile shopping/inventory/contribution views implemented. 26 synthetic assertions passed. Actual plan not activated, no migrations executed. Gate 05 not accepted; SQL/API/browser tests and complete reconciliation remain outstanding. Next: financial settlement using non-void purchase cents as source, not a duplicate expense entry.

## Task 06 checkpoint

Integer-cent settlement, versioned financial policies, purchase-derived costs, additional expenses, contribution valuation, direct confirmed transfers and budget dashboard implemented. 32 synthetic engine assertions passed. CI now reports failures, with job log retrieval returning 404; root cause unresolved. Gate 06 not accepted. No production writes, migration, activation, merge or deployment. Next: Task 07 operational tasks, kitchen timeline, equipment and program.

## Task 07 checkpoint

Operational workspace, source-proposal import, revisioned task actions, equipment, program, family view and derived scheduling warnings implemented. 25 pure assertions passed. Actual plan not activated, no migrations executed. CI failure logs still inaccessible. Gate 07 not accepted; source mapping, SQL/API/browser testing and full reconciliation outstanding. Next: Task 08 communication, notifications and dynamic exports.

Task 07 follow-up: 30 pure assertions passed, including assigned-task acceptance and stale recipe/product references. CI remains unresolved; no increase in accepted release gates.

## Task 08 checkpoint

In-app inbox, private decision workflow, shared context chat and thirteen role-scoped CSV/print reports implemented. 25 pure assertions passed. No external delivery, production migration or deployment. CI still failed with inaccessible logs. Gate 08 unaccepted. Next: Task 09 integrated QA, security, data reconciliation and isolated preview.

Task 08 follow-up: 43 pure assertions passed, including all report types and quantity/cents preservation. Badge refresh and exact contribution acceptance scope added. Release gate unchanged pending integration checks.

## Task 09 integration checkpoint

PostgreSQL 17: migrations 001–010 applied twice in a temporary namespace containing only synthetic data on an existing non-production branch. Explicit rollback marker verified; namespace absent afterward. Additional eight read-query checks exercised actual shopping, finance, operations, inbox, decisions and group-chat SQL. No production changes. Python importer 13/13 on files verified by Git blob SHA. Private operational records are admin-only until explicit review; menu proposal retries now carry stable request IDs and failed edits remain mounted. Export consistency uses before/after fingerprints across mutable registers (not serializable). CI reorganized into independent core, integration and browser jobs; previous job logs 404, root cause not proven. Production remains NO-GO pending actual full API/browser run and fixture-only preview.

Task 09 reconciliation found a real activation blocker: the workbook's short household labels differ from live household display titles. Stable member-to-household bindings now resolve this without rewriting source labels; validate current submitted revision, name, child flag and meal coverage. Rebuild the private bound envelope outside Git before staging.

## Task 09 acceptance decision (2026-12-02)

Gate 02 accepted on direct Python importer, private reconciliation and actual PostgreSQL staging/rollback evidence. Weighted accepted progress: 20% (01+02). Implemented feature coverage remains 85%; gate 09 partial, not accepted. NO-GO for production. See docs/event-os-qa-20261202.md for exact evidence and remaining blockers. New CI run 46957790588 still fails all three jobs, steps/logs unavailable. No preview, merge, production migration or activation.

## Task 10 recovery

See docs/event-os-release-recovery.md. New private revision-bound envelope, 5 actual Node menu tests, 13 importer tests, 8 rollback SQL checks and 21 Chromium component checks. Full release still NO-GO; weighted accepted 20%, coverage 85%. Added portable preflight and independent runner availability probe. Production unchanged.

Follow-up: 38 additional mutation SQL assertions passed (23 procurement/finance, 15 collaboration); both synthetic schemas rolled back. Historical contribution credits now block settlement on stale mapping pending reconciliation. See release recovery report. Accepted 20%, coverage 85%; production NO-GO.
