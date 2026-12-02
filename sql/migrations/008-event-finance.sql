-- Requires 007; no automatic policy, costs or payments.
BEGIN;
CREATE TABLE IF NOT EXISTS t27_event_finance_policies (
 id bigint GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
 policy jsonb NOT NULL CHECK(jsonb_typeof(policy)='object'),
 actor text NOT NULL,created_at timestamptz NOT NULL DEFAULT now()
);
CREATE TABLE IF NOT EXISTS t27_event_finance_state (
 id integer PRIMARY KEY CHECK(id=1),revision integer NOT NULL DEFAULT 0 CHECK(revision>=0),
 active_policy_id bigint REFERENCES t27_event_finance_policies(id)
);
INSERT INTO t27_event_finance_state(id) VALUES(1) ON CONFLICT DO NOTHING;
CREATE TABLE IF NOT EXISTS t27_event_finance_entries (
 id uuid PRIMARY KEY,
 household_id text NOT NULL REFERENCES households(id),
 kind text NOT NULL CHECK(kind IN ('expense','transfer','credit')),
 cents integer NOT NULL CHECK(cents BETWEEN 1 AND 1000000000),
 category text,
 to_household_id text REFERENCES households(id),
 contribution_id text,
 contribution_snapshot jsonb,
 occurred_on date NOT NULL,
 reference text NOT NULL,note text NOT NULL DEFAULT '',
 status text NOT NULL CHECK(status IN ('pending','approved','rejected','voided')),
 input jsonb NOT NULL,
 revision integer NOT NULL DEFAULT 1 CHECK(revision>0),
 actor text NOT NULL,created_at timestamptz NOT NULL DEFAULT now(),
 resolved_by text,resolved_at timestamptz,resolution_note text,
 CHECK((kind='expense' AND category IS NOT NULL AND to_household_id IS NULL AND contribution_id IS NULL AND contribution_snapshot IS NULL) OR
       (kind='transfer' AND category IS NULL AND to_household_id IS NOT NULL AND to_household_id<>household_id AND contribution_id IS NULL AND contribution_snapshot IS NULL) OR
       (kind='credit' AND category IS NULL AND to_household_id IS NULL AND contribution_id IS NOT NULL AND contribution_snapshot IS NOT NULL))
);
CREATE UNIQUE INDEX IF NOT EXISTS t27_finance_credit_once ON t27_event_finance_entries(household_id,contribution_id) WHERE kind='credit' AND status IN ('pending','approved');
CREATE TABLE IF NOT EXISTS t27_event_finance_audit (
 id bigint GENERATED ALWAYS AS IDENTITY PRIMARY KEY, actor text NOT NULL, action text NOT NULL,
 target text NOT NULL, detail jsonb NOT NULL DEFAULT '{}'::jsonb,created_at timestamptz NOT NULL DEFAULT now()
);
COMMIT;
