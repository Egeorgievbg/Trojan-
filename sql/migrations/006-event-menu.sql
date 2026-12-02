-- Additive; requires 005. No automatic activation.
BEGIN;
CREATE TABLE IF NOT EXISTS t27_event_change_requests (
 id uuid PRIMARY KEY,
 household_id text NOT NULL REFERENCES households(id),
 base_revision integer NOT NULL CHECK(base_revision>=0),
 operation jsonb NOT NULL CHECK(jsonb_typeof(operation)='object'),
 status text NOT NULL DEFAULT 'pending' CHECK(status IN ('pending','accepted','rejected')),
 created_at timestamptz NOT NULL DEFAULT now(),
 resolved_at timestamptz,
 resolved_by text
);
CREATE TABLE IF NOT EXISTS t27_event_plan_audit (
 id bigint GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
 revision integer NOT NULL UNIQUE,
 prior_version_id bigint REFERENCES t27_event_plan_versions(id),
 version_id bigint NOT NULL REFERENCES t27_event_plan_versions(id),
 actor text NOT NULL,
 action text NOT NULL CHECK(action IN ('activate','restore','edit','accept')),
 request_id uuid REFERENCES t27_event_change_requests(id),
 created_at timestamptz NOT NULL DEFAULT now()
);
-- All admin transitions take the same state row lock before touching a request.
-- Call only from the authenticated, validated server handler.
CREATE OR REPLACE FUNCTION t27_transition_event_plan(
 p_revision integer,p_target bigint,p_actor text,p_action text,p_request uuid
) RETURNS integer LANGUAGE plpgsql SECURITY INVOKER AS $$
DECLARE v_revision integer; v_prior bigint; v_base integer; v_status text;
BEGIN
 SELECT revision,active_version_id INTO v_revision,v_prior FROM t27_event_plan_state WHERE id=1 FOR UPDATE;
 IF NOT FOUND OR v_revision<>p_revision THEN RETURN NULL; END IF;
 IF p_action IS NULL OR p_action NOT IN ('activate','restore','edit','accept','reject') OR p_actor IS NULL OR length(p_actor)=0 THEN
  RAISE EXCEPTION 'Invalid transition';
 END IF;
 IF p_action IN ('accept','reject') THEN
  SELECT r.base_revision,r.status INTO v_base,v_status FROM t27_event_change_requests r
   JOIN households h ON h.id=r.household_id WHERE r.id=p_request AND h.archived_at IS NULL FOR UPDATE OF r;
  IF NOT FOUND OR v_status<>'pending' OR (p_action='accept' AND v_base<>p_revision) THEN RETURN NULL; END IF;
 ELSE
  IF p_request IS NOT NULL THEN RAISE EXCEPTION 'Unexpected request'; END IF;
 END IF;
 IF p_action='reject' THEN
  UPDATE t27_event_change_requests SET status='rejected',resolved_at=now(),resolved_by=p_actor WHERE id=p_request;
  RETURN v_revision;
 END IF;
 IF p_target IS NULL OR NOT EXISTS(SELECT 1 FROM t27_event_plan_versions WHERE id=p_target) THEN RAISE EXCEPTION 'Missing target version'; END IF;
 UPDATE t27_event_plan_state SET active_version_id=p_target,revision=revision+1 WHERE id=1 RETURNING revision INTO v_revision;
 IF p_action='accept' THEN
  UPDATE t27_event_change_requests SET status='accepted',resolved_at=now(),resolved_by=p_actor WHERE id=p_request;
 END IF;
 INSERT INTO t27_event_plan_audit(revision,prior_version_id,version_id,actor,action,request_id)
 VALUES(v_revision,v_prior,p_target,p_actor,p_action,p_request);
 RETURN v_revision;
END $$;
REVOKE ALL ON FUNCTION t27_transition_event_plan(integer,bigint,text,text,uuid) FROM PUBLIC;
COMMIT;
