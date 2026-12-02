-- Operational workspace; food stock stays in migration 007.
BEGIN;
CREATE TABLE IF NOT EXISTS t27_event_ops_state(
 id integer PRIMARY KEY CHECK(id=1), revision integer NOT NULL DEFAULT 0 CHECK(revision>=0),
 payload jsonb NOT NULL DEFAULT '{"tasks":[],"equipment":[],"program":[],"importedVersion":null}'::jsonb CHECK(jsonb_typeof(payload)='object')
);
INSERT INTO t27_event_ops_state(id) VALUES(1) ON CONFLICT DO NOTHING;
CREATE TABLE IF NOT EXISTS t27_event_ops_audit(
 request_id uuid PRIMARY KEY, actor text NOT NULL, operation jsonb NOT NULL,
 revision integer NOT NULL UNIQUE, previous_payload jsonb NOT NULL, created_at timestamptz NOT NULL DEFAULT now()
);
COMMIT;
