BEGIN;
SET LOCAL lock_timeout = '4s';
SET LOCAL search_path = pg_catalog;

-- Only the public invokers belong to the Data API. SQL-standard bodies bind
-- the implementation OID at creation, so clients never need schema USAGE.
CREATE SCHEMA rpc_internal;
REVOKE ALL ON SCHEMA rpc_internal FROM PUBLIC, anon, authenticated, service_role;
ALTER DEFAULT PRIVILEGES IN SCHEMA rpc_internal REVOKE EXECUTE ON FUNCTIONS FROM PUBLIC;

DO $migration$
DECLARE
  target regprocedure;
  fn record;
  wrapper text;
  params text;
  relation regclass;
BEGIN
  FOREACH target IN ARRAY ARRAY[
    'public.admin_cancel_fishing_trip(uuid,text)',
    'public.admin_reset_operational_data(text)',
    'public.admin_set_fishing_trip_visibility(uuid,boolean,text)',
    'public.admin_set_user_status(uuid,text,text)',
    'public.cancel_trip_participation(uuid)',
    'public.confirm_fishing_trip(uuid)',
    'public.decide_trip_participation(uuid,text)',
    'public.delete_my_fishing_trip_draft(uuid)',
    'public.get_admin_dashboard(integer)',
    'public.get_public_fishing_trip(uuid)',
    'public.get_trip_organizer_summary(uuid)',
    'public.list_my_hidden_trip_ids()',
    'public.list_my_trip_feedback()',
    'public.list_my_trip_participations()',
    'public.list_trip_group_members(uuid)',
    'public.list_trip_invite_candidates(uuid,text,integer)',
    'public.list_trip_participation_requests(uuid)',
    'public.remove_my_push_subscription(text)',
    'public.request_trip_participation(uuid,text)',
    'public.search_fishing_trips(text,text,smallint,text,timestamptz,timestamptz,integer)',
    'public.send_test_push_notification()',
    'public.send_trip_invitation(uuid,uuid)',
    'public.set_my_trip_history_hidden(uuid,boolean)',
    'public.submit_trip_feedback(uuid,boolean,boolean,boolean,smallint,text)',
    'public.upsert_my_push_subscription(text,text,text,bigint)'
  ]::regprocedure[] LOOP
    SELECT p.*, pg_get_function_arguments(p.oid) AS args,
           pg_get_function_result(p.oid) AS result,
           pg_get_function_identity_arguments(p.oid) AS identity_args
    INTO STRICT fn FROM pg_proc p WHERE p.oid = target;
    IF NOT fn.prosecdef OR fn.proowner <> 'postgres'::regrole
       OR NOT coalesce(fn.proconfig @> ARRAY['search_path=""'], false)
       OR NOT has_function_privilege('authenticated',target,'EXECUTE')
       OR has_function_privilege('anon',target,'EXECUTE') <> (fn.proname='get_public_fishing_trip')
    THEN RAISE EXCEPTION 'Unexpected security contract for %',target; END IF;

    SELECT coalesce(string_agg('$' || i, ', ' ORDER BY i),'') INTO params
      FROM generate_series(1, fn.pronargs) i;
    wrapper := format('public.%I(%s)',fn.proname, fn.identity_args);
    EXECUTE format('ALTER FUNCTION %s SET SCHEMA rpc_internal',target);
    EXECUTE format(
      'CREATE FUNCTION public.%I(%s) RETURNS %s LANGUAGE sql %s SECURITY INVOKER
         SET search_path = '''' BEGIN ATOMIC SELECT * FROM rpc_internal.%I(%s); END',
      fn.proname, fn.args, fn.result,
      CASE fn.provolatile WHEN 's' THEN 'STABLE' ELSE 'VOLATILE' END,
      fn.proname, params
    );
    EXECUTE format('REVOKE ALL ON FUNCTION %s, %s FROM PUBLIC, anon, authenticated, service_role',target,wrapper);
    EXECUTE format('GRANT EXECUTE ON FUNCTION %s, %s TO authenticated, service_role',target,wrapper);
    IF fn.proname = 'get_public_fishing_trip' THEN
      EXECUTE format('GRANT EXECUTE ON FUNCTION %s, %s TO anon',target,wrapper);
    END IF;
  END LOOP;

  -- RPC-only tables. A restrictive policy prevents direct access even if a
  -- future migration accidentally adds a grant and a permissive policy.
  FOREACH relation IN ARRAY ARRAY[
    'community.alerts','community.blocks','community.messages','community.reports',
    'public.push_outbox','public.push_subscriptions','public.trip_history_preferences','public.trip_invitations'
  ]::regclass[] LOOP
    EXECUTE format('REVOKE ALL ON TABLE %s FROM PUBLIC, anon, authenticated',relation);
    EXECUTE format('CREATE POLICY rpc_only ON %s AS RESTRICTIVE FOR ALL TO anon, authenticated
                    USING (false) WITH CHECK (false)',relation);
  END LOOP;
END
$migration$;

NOTIFY pgrst, 'reload schema';
COMMIT;
