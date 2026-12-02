# Release recovery — Task 10 (2026-12-02)

Status: NO-GO. Candidate source is hardened, but full release acceptance is incomplete.

## Evidence
- Actual Node 22 menu suite: 5/5 tests, exact Git blob hashes checked. Attached private V2 digest validated. Private V3 differs only by revision bindings, matched the unchanged four finalized survey revisions; strict activation passed locally, EUR 485.01, 80 products, 203 packs. No private payload in Git.
- Python importer 13/13, exact blob hashes match.
- Updated menu and hub projection tests: 54 assertions passed in JS isolate; not a full Node suite.
- PostgreSQL 17: eight new checks of the exact transition SQL in a synthetic rollback-only schema on an existing non-production branch. Correct bindings activate; stale draft, new finalized revision, transferred and archived member reject; restore and reject work. Rollback verified. Existing row locks do not prove serializable concurrent inserts.
- Actual Chromium 144 component DOM checks: 21/21; four source files matched Git blob hashes. In-memory fixture with simulated fetch responses, import/export adaptation and test UUID source if needed; 360/390/430/768/1440 px for guest and admin. Real local HTTP navigation blocked by browser policy; not full API/browser E2E.
- Changes: organizer-only source recipe notes; explicit public instructions/yield review; edits invalidate review; stable household and finalized survey revision checks; stale coverage withheld. Strict activation rejects older V2 envelope without revision binding; use private V3, not committed.
- New synthetic API integration test added; not executed because dependency/runner blockers persist.
- CI last confirmed run 46958630713 failed all three jobs in about four seconds, no steps/artifacts. Permission endpoint inaccessible, job log unavailable in previous runs. Added independent no-checkout runner smoke job. No claim that infrastructure cause is known.
- Vercel lookup by name and repository URL in personal and team scopes returned no project. Railway no matching project. DNS resolution to GitHub/npm still blocked. No isolated deployed preview.

## Portable recovery
On an authorized network-enabled development workstation checkout feature/event-os and the candidate SHA, then run `node scripts/release-preflight.mjs`. Node >=22, Python 3 and network access required. Script whitelists environment variables and does not inherit app secrets, runs importer/core/install/full tests/build/browser/audit and saves logs in a temporary directory. It does not deploy or mutate Git or remote databases. Return summary and nonsecret failing logs. This script is syntax checked; complete execution remains unverified here.

## Release gates
Implemented feature coverage 85%; accepted weighted progress 20% (01+02). Remaining HTTP, concurrent-write, full build, dependency audit, preview and full mobile journeys block gates 03–09. No production release approval. No main merge, migration, plan staging, activation, real notifications, deployment or paid resources. Prior rollback-only SQL tests are not a production backup drill.

When the entire release suite passes and an isolated fixture-only preview is verified, prepare fresh backup/rollback and obtain separate explicit authorization before any production actions. Do not treat this report or V3 as approval.

## Final candidate checkpoint

Candidate implementation/testing commit `6d8d282cc9631e92cb84e9d116e5a5e81d8d1f3b`. Six dependency-free suites re-executed from GitHub source in JS isolate: 195/195 assertions (menu 29, shopping 26, finance 32, operations 40, delivery 43, hub 25). Actual Node menu and Python tests are separate executed subsets, not independent counts to add to the 195. CI run 46966075844 failed all four jobs, including the no-checkout `runner-smoke` job. Smoke job has no reported steps, log fetch returned 404 BlobNotFound. This is evidence against an application dependency being the sole cause; exact runner/settings/billing root cause is not established. Main remains `a461c581dc250a77aa934cb90b32b9de4b536f5d`; production read-only check shows Event OS tables absent, four finalized surveys and zero accepted contributions. No-go remains. No production authorization requested or implied.
