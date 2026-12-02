# Event OS / Task 02: private workbook staging

## Sources of truth

The existing submitted survey remains authoritative for attendance, preferences, diet restrictions, and contribution proposals. Existing acceptances, purchases and financial facts are never inferred from the planning workbook. The imported draft is a versioned snapshot, not an activated menu. The current legacy menu and purchases remain unchanged until the future approval/transition gate. No production workbook, personal data or generated private JSON belongs in Git.

## Mapping (18 sheets)

| Sheet | Treatment |
|---|---|
| Обзор | Reference/derived summary; independently recompute core totals |
| Присъствие | Member references and meal/night coverage, not survey writes |
| Гласове | Validate aggregate vote counts; live survey authoritative |
| Режими | Reference only, read current survey at authorized access |
| Меню | Nine named meal slots, time, proposed owner, summary |
| Индивидуално меню | Private source member key × slot, text coverage |
| Рецепти | Meal-specific recipe/variant or common supply card |
| Съставки | Canonical product IDs and batch quantities |
| Покупки | Product master, unit, pack size, planning price and purchase window; verify cached calculated values against ingredients |
| Приноси | Private reference proposals; never create approval |
| Бюджет | Exact decimal base total and reserve; independently reconcile categories and grand total |
| Разплащане | Derived reference; recompute after approved policy, do not create payments |
| График | Draft source notes for task normalization |
| Инвентар | Draft source notes for inventory normalization |
| Решения | Private reference questions |
| Ценови източници | Planning price provenance notes |
| Програма | Draft source program notes |
| Разход по хранене | Derived reference, recalculate in operational phase |

The draft schema deliberately separates recipes, ingredient links, products and meal coverage; kg/l convert to integer grams/ml, counts are integer pieces. Source identifiers are normalized name hashes scoped by meal for recipe cards; these are import identifiers, NOT persistent member authentication IDs. Resolve private member references against actual active database IDs before exposure. Duplicate display names must be resolved explicitly. Ingredient quantities represent the entire recipe batch, not per-person amounts. Recipe yield/portion descriptions are text and cannot yet be safely scaled without a reviewed numeric recipe model. Schedule, inventory, program and contribution notes require typed domain conversion before editing in the hub. No automated allergen approval.

## Private workflow

Run Python 3 (stdlib only), outside the public repository for private input/output:

    python3 scripts/import-event-plan.py /private/plan.xlsx
    python3 scripts/import-event-plan.py /private/plan.xlsx --output /private/new-draft.json
    python3 tests/test_event_import.py

The first command is read-only dry-run. The optional JSON output is created exclusively with mode 0600. It contains private references and must not be shared publicly. XLSX formulas are not executed; relevant cached values are checked independently, and missing caches/errors are rejected. Formula floating-point noise is tolerated only for cached shopping quantities. No network or database writes occur.

The additive migration creates immutable-by-convention draft snapshots and an initially null active-version pointer. A trusted database owner can stage a canonical payload via parameterized SELECT t27_stage_event_plan($1) after validating the exact payload. Canonical encoding is Python json.dumps(payload,ensure_ascii=False,sort_keys=True,separators=(',',':')). Repeat calls for the same canonical bytes return the same version ID. No activation API exists at this stage. Staging function execution is revoked from PUBLIC; validate the intended privileged operator and runtime grants before any authorized deployment. The SQL validates envelope shape, not full business semantics; only use output from the trusted offline validator. Do not expose it directly to guest input.

Rollback: no current pointer is changed by staging. For future activation, preserve previous snapshot and switch pointer only via an audited, version-checked organizer operation. No destructive downgrade or survey rewrite is needed.

## Task 02 acceptance / remaining work

The actual workbook was audited privately and dry-run reconciled independently; the Python importer passed 13 local synthetic tests. The SQL integration test is included for isolated PGlite; running it and the full repository suite depends on available dependencies or CI. No production migration or stage operation was performed. Before gate acceptance, verify the migration in isolated PostgreSQL/PGlite, bind member references to verified source IDs privately, and review typed conversion of source notes in the appropriate later modules. Do not claim production deployment or a completed hub.

Task 09: private bound payloads may include `member_binding_households`, keyed by source member reference. This stable household ID is checked against the live member record, while the original workbook family label remains unchanged. Complete maps are required when present. Legacy payloads fall back to exact normalized family title comparison. Activation additionally requires the latest survey revision to be submitted. Never commit actual bindings or household labels.

Release recovery: the strict activation path additionally requires `member_binding_revisions`, keyed by source reference. It must match every participant's current submitted survey revision. Guest projections hide stale individual coverage even if a newer finalized survey retains the same attendance. Rebinding requires a reviewed source plan, never automatic approval. V2 remains archived; a separately prepared private revision-bound envelope is required for activation. The transition query locks existing member/household/survey rows and compares bindings before calling the existing menu CAS function; this is not a serializable phantom-insert guarantee.
