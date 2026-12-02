-- Staging only. No automatic activation, survey or legacy menu writes.
BEGIN;
CREATE TABLE IF NOT EXISTS t27_event_plan_versions (
  id bigint GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
  digest text NOT NULL UNIQUE CHECK (digest ~ '^[0-9a-f]{64}$'),
  payload jsonb NOT NULL CHECK (jsonb_typeof(payload) = 'object'
    AND payload @> '{"schema_version":1,"status":"draft"}'::jsonb),
  created_at timestamptz NOT NULL DEFAULT now()
);
CREATE TABLE IF NOT EXISTS t27_event_plan_state (
  id integer PRIMARY KEY CHECK(id=1),
  active_version_id bigint REFERENCES t27_event_plan_versions(id),
  revision integer NOT NULL DEFAULT 0 CHECK(revision>=0)
);
INSERT INTO t27_event_plan_state(id) VALUES(1) ON CONFLICT DO NOTHING;
CREATE OR REPLACE FUNCTION t27_stage_event_plan(p_canonical text) RETURNS bigint
LANGUAGE plpgsql SECURITY INVOKER AS $$
DECLARE v_id bigint; v_payload jsonb; v_digest text;
BEGIN
  IF p_canonical IS NULL OR octet_length(p_canonical)>5000000 THEN
    RAISE EXCEPTION 'Invalid import size';
  END IF;
  v_payload := p_canonical::jsonb;
  IF NOT coalesce(v_payload @> '{"schema_version":1,"status":"draft"}'::jsonb,false)
    OR coalesce(jsonb_typeof(v_payload->'meals'),'')<>'object'
    OR coalesce(jsonb_typeof(v_payload->'cards'),'')<>'object'
    OR coalesce(jsonb_typeof(v_payload->'ingredients'),'')<>'array'
    OR coalesce(jsonb_typeof(v_payload->'products'),'')<>'object' THEN
    RAISE EXCEPTION 'Invalid draft envelope';
  END IF;
  v_digest := encode(sha256(convert_to(p_canonical,'UTF8')),'hex');
  INSERT INTO t27_event_plan_versions(digest,payload) VALUES(v_digest,v_payload)
    ON CONFLICT(digest) DO NOTHING RETURNING id INTO v_id;
  IF v_id IS NULL THEN
    SELECT id INTO STRICT v_id FROM t27_event_plan_versions WHERE digest=v_digest AND payload=v_payload;
  END IF;
  RETURN v_id;
END $$;
REVOKE ALL ON FUNCTION t27_stage_event_plan(text) FROM PUBLIC;
COMMIT;
