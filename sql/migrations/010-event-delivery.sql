-- Additive in-app read markers, decisions and shared chat. Existing push/private messages stay intact.
BEGIN;
ALTER TABLE t27_contribution_acceptances ADD COLUMN IF NOT EXISTS accepted_at timestamptz;
ALTER TABLE t27_contribution_acceptances ALTER COLUMN accepted_at SET DEFAULT now();
CREATE TABLE IF NOT EXISTS t27_event_inbox_reads(
 actor_key text NOT NULL,event_key text NOT NULL,read_at timestamptz NOT NULL DEFAULT now(),
 PRIMARY KEY(actor_key,event_key)
);
CREATE TABLE IF NOT EXISTS t27_event_inbox_preferences(
 actor_key text PRIMARY KEY,categories text[] NOT NULL,updated_at timestamptz NOT NULL DEFAULT now()
);
CREATE TABLE IF NOT EXISTS t27_event_decisions(
 id uuid PRIMARY KEY,source_key text UNIQUE,source_note text NOT NULL DEFAULT '',
 question text NOT NULL CHECK(length(question) BETWEEN 1 AND 500),category text NOT NULL,
 household_id text REFERENCES households(id),visibility text NOT NULL CHECK(visibility IN ('private','household','shared')),
 due_on date,status text NOT NULL CHECK(status IN ('open','clarify','proposed','confirmed','cancelled')),
 proposal text NOT NULL DEFAULT '',resolution text NOT NULL DEFAULT '',
 revision integer NOT NULL DEFAULT 1 CHECK(revision>0),updated_at timestamptz NOT NULL DEFAULT now(),
 CHECK(visibility<>'household' OR household_id IS NOT NULL),
 CHECK(visibility<>'shared' OR household_id IS NULL),
 CHECK(status<>'confirmed' OR length(trim(resolution))>0)
);
CREATE TABLE IF NOT EXISTS t27_event_decision_audit(
 id bigint GENERATED ALWAYS AS IDENTITY PRIMARY KEY,decision_id uuid NOT NULL REFERENCES t27_event_decisions(id),
 actor text NOT NULL,revision integer NOT NULL,previous jsonb,created_at timestamptz NOT NULL DEFAULT now(), UNIQUE(decision_id,revision)
);
CREATE TABLE IF NOT EXISTS t27_event_group_messages(
 id uuid PRIMARY KEY,household_id text REFERENCES households(id),sender_role text NOT NULL CHECK(sender_role IN ('admin','guest')),
 body text NOT NULL CHECK(length(body) BETWEEN 1 AND 1200),
 context_kind text NOT NULL CHECK(context_kind IN ('general','task','meal')),
 context_id text NOT NULL DEFAULT '',created_at timestamptz NOT NULL DEFAULT now(),
 CHECK((sender_role='guest' AND household_id IS NOT NULL) OR (sender_role='admin' AND household_id IS NULL))
);
CREATE INDEX IF NOT EXISTS t27_group_message_time ON t27_event_group_messages(created_at DESC);
COMMIT;
