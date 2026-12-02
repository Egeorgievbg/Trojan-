-- Requires 005/006. No automatic import or legacy mutations.
BEGIN;
CREATE TABLE IF NOT EXISTS t27_event_supply_entries (
 id uuid PRIMARY KEY,
 household_id text NOT NULL REFERENCES households(id),
 product_id text NOT NULL CHECK(product_id ~ '^[0-9a-f]{32}$'),
 product_title text NOT NULL,
 unit text NOT NULL CHECK(unit IN ('g','ml','piece')),
 kind text NOT NULL CHECK(kind IN ('purchase','stock')),
 quantity integer NOT NULL CHECK(quantity BETWEEN 1 AND 100000000),
 cost_cents integer NOT NULL CHECK(cost_cents BETWEEN 0 AND 100000000 AND (kind='purchase' OR cost_cents=0)),
 purchase_date date NOT NULL,
 store text NOT NULL DEFAULT '',
 payer text NOT NULL DEFAULT '',
 note text NOT NULL DEFAULT '',
 plan_version_id bigint NOT NULL REFERENCES t27_event_plan_versions(id),
 input jsonb NOT NULL,
 created_by text NOT NULL,
 created_at timestamptz NOT NULL DEFAULT now(),
 voided_at timestamptz,voided_by text,void_reason text,
 CHECK ((voided_at IS NULL AND voided_by IS NULL AND void_reason IS NULL) OR
        (voided_at IS NOT NULL AND voided_by IS NOT NULL AND void_reason IS NOT NULL))
);
CREATE INDEX IF NOT EXISTS t27_supply_product_idx ON t27_event_supply_entries(product_id) WHERE voided_at IS NULL;
CREATE TABLE IF NOT EXISTS t27_event_shopping_claims (
 product_id text PRIMARY KEY CHECK(product_id ~ '^[0-9a-f]{32}$'),
 household_id text NOT NULL REFERENCES households(id),
 created_at timestamptz NOT NULL DEFAULT now()
);
-- Conversion only, NOT a second approval register. Deletion of approval removes conversion.
CREATE TABLE IF NOT EXISTS t27_event_contribution_mappings (
 household_id text NOT NULL,
 contribution_id text NOT NULL,
 plan_version_id bigint NOT NULL REFERENCES t27_event_plan_versions(id),
 proposal jsonb NOT NULL,
 target_kind text NOT NULL CHECK(target_kind IN ('product','recipe')),
 target_id text NOT NULL CHECK(target_id ~ '^[0-9a-f]{32}$'),
 amount integer NOT NULL CHECK(amount BETWEEN 1 AND 100000000),
 unit text NOT NULL CHECK((target_kind='recipe' AND unit='bps' AND amount<=10000) OR (target_kind='product' AND unit IN ('g','ml','piece'))),
 stage text NOT NULL CHECK(stage IN ('approved','delivered','used')),
 note text NOT NULL,
 revision integer NOT NULL DEFAULT 1 CHECK(revision>0),
 actor text NOT NULL,updated_at timestamptz NOT NULL DEFAULT now(),
 PRIMARY KEY(household_id,contribution_id),
 FOREIGN KEY(household_id,contribution_id) REFERENCES t27_contribution_acceptances(household_id,contribution_id) ON DELETE CASCADE
);
CREATE TABLE IF NOT EXISTS t27_event_procurement_audit (
 id bigint GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
 actor text NOT NULL,action text NOT NULL,target text NOT NULL,
 detail jsonb NOT NULL DEFAULT '{}'::jsonb,created_at timestamptz NOT NULL DEFAULT now()
);
COMMIT;
