# Task 09 — integration QA, 2026-12-02

Decision: NO-GO for production. The task is partially completed; no preview was published. Tested implementation commit: `a526c83d1669d54e3c5bd9000a01f68787721174`. Report commit does not change application code.

## Evidence actually executed

- PostgreSQL 17 on an existing non-production branch: created a uniquely named temporary namespace inside a single transaction, set search_path to that namespace and pg_catalog, loaded repository schema and synthetic seed, applied migrations 001–004, inserted synthetic V2 survey/submission/old approval, applied 005–010, then reapplied 001–010. Checked data preservation, old acceptance timestamp null, third-night upgrade, inactive default, idempotent staging, activation CAS, stale revision, FK, unique claim, stock-cost constraint, unique live credit, decision scope, unique inbox marker. Explicit SQLSTATE P7777 success sentinel caused rollback; separate catalog read confirmed namespace absent. No existing public tables were used for fixture writes.
- Second isolated rollback transaction exercised eight exact read queries extracted from repository route source with synthetic bindings: procurement snapshot, finance purchase/meal snapshot, operations snapshot, inbox scope for two households, private decision scope for two households, group message. All passed, rollback verified.
- Third isolated rollback transaction exercised final report fingerprint repeatability and changes on claim/finance writes, and menu proposal insert/duplicate prevention (five checks). All passed, rollback verified.
- Python importer: 13/13 tests passed locally. Git blob hashes of both local files match repository. Fresh original workbook dry-run matched original private bound payload excluding binding metadata, stable digest across rerun, independent decimal reconciliation.
- Node.js 22.16.0: actual node --test on exact menu engine and test files (Git blob hashes verified), 3/3 tests passed. Real private V1 failed activation validation because display household labels differ; revised private V2 with stable household IDs passed against current read-only member snapshot. 14 members, 80 products, 203 packs, rounded base EUR 440.92, total EUR 485.01. No private payload committed.
- Six pure test suites from repository sources executed in JS isolate with import/export adaptation and assertion helper: 171 assertions passed (menu 18, procurement 26, finance 32, operations 40, delivery 43, hub projection 12). This is not a full Node test run; menu tests overlap with the actual Node run, do not add them as independent total.
- Focused static scan of 20 active JS modules: no syntax errors in stripped-module parsing; no matches for known private household IDs/titles and selected secret patterns. Not a complete repository/history or security penetration audit.
- Production read-only reconciliation: 4 active families, 14 active participants (8 adults/6 children), 4 finalized submissions, 14 complete attendance records, 126 individual meals, 42 person nights, 11 proposed/0 accepted contributions, zero legacy menu/purchase rows, Event OS schema absent. Original workbook and bound package: 32 cards incl. common stock, 185 ingredient rows, 80 products, 203 packs, 27 tasks, 24 equipment, 8 program proposals, 9 private decisions, base 440.921 EUR, with reserve 485.01 EUR. Prices remain estimates.

## Fixed and regression-tested

1. Unreviewed imported operations could expose private titles/notes. Guest projection now excludes unapproved tasks/program and unshared equipment; hidden dependency/resource IDs withheld; group context limited to approved tasks.
2. Menu proposal retry could create duplicate records; stable UUID and scoped exact payload replay added. Failed menu edits retain mounted input. Navigation/logout guards added.
3. Reports only checked menu revision; before/after fingerprint now covers mutable registers and rejects detected changes. This is optimistic consistency, not a serializable snapshot. Authoritative totals added separately from rounded line values.
4. Actual activation blocked by differing workbook/database household labels. Stable household-ID map added; source labels preserved, current finalized survey required. Private V2 validated locally using actual engine.

## Remaining release blockers

- CI run 46957790588: browser, integration, core all failure; job steps absent, logs HTTP 404 BlobNotFound, no artifacts. Independent core/integration/browser jobs added, but infrastructure root cause remains unknown. Do not equate SQL or pure tests with CI success.
- Local network/DNS prevented checkout and npm dependency retrieval; no npm ci, full npm test, build, npm audit or Playwright integration execution. Full authenticated HTTP journeys, concurrent writes, all failure modes and mobile/accessibility remain unverified. PostgreSQL rollback schema tests do not prove a full standalone fixture database or concurrent transactions.
- Vercel connected project search returned empty. Existing preview database clones not confirmed fixture-only; no new paid resources or preview deployment. No real screenshots.
- Private food restrictions still need participant confirmation; raw instructions and operational links need explicit organizer review before sharing. Equipment capacity and food safety are not established by data model. External push/retry queue, receipt uploads, native XLSX, and specialized family report are backlog unless required by acceptance. No automated money movement.
- Need a fresh backup and tested code/database recovery procedure before production; SQL sandbox rollback demonstrated but is not a production rollback drill.

## Acceptance matrix

| Gate | Weight | Status |
|---|---:|---|
| 01 baseline/branch | 5 | accepted |
| 02 import and validation | 15 | accepted: original workbook dry-run, stable IDs/units, exact reconciliation, importer tests and real SQL staging/idempotence |
| 03 family hub | 10 | implementation and projection checked; HTTP/browser gate open |
| 04 menu | 15 | calculation, real private activation validation and SQL CAS checked; API/browser/food coverage gate open |
| 05 procurement | 15 | calculation and SQL checks; full API/concurrency gate open |
| 06 finance | 10 | integer cents and SQL checks; full API/concurrency gate open |
| 07 operations | 10 | engine and SQL snapshot; source review/browser gate open |
| 08 communications/reports | 5 | engine, SQL scope and export fingerprints; full API/browser gate open |
| 09 integration/preview | 10 | partial, not accepted |
| 10 production | 5 | not started |

Implemented feature coverage: 85% (gates 01–08); accepted weighted progress: 20%. Do not mechanically add gate 09 weight. Production unchanged, main unchanged, no actual messages or push, no private data staged. Next: finish remaining release prerequisites and obtain explicit production authorization before any production action.
