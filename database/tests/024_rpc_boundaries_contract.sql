BEGIN;
DO $contract$
DECLARE
  impl record;
  api regprocedure;
  relation regclass;
  checked integer := 0;
BEGIN
  IF has_schema_privilege('anon','rpc_internal','USAGE')
    OR has_schema_privilege('authenticated','rpc_internal','USAGE')
    OR EXISTS (SELECT FROM pg_proc WHERE pronamespace = 'public'::regnamespace
      AND prosecdef AND (has_function_privilege('anon',oid,'EXECUTE')
        OR has_function_privilege('authenticated',oid,'EXECUTE'))) THEN
    RAISE EXCEPTION 'Privileged client API exposed';
  END IF;
  FOR impl IN SELECT * FROM pg_proc WHERE pronamespace='rpc_internal'::regnamespace LOOP
    checked := checked + 1;
    api := format('public.%I(%s)',impl.proname,oidvectortypes(impl.proargtypes))::regprocedure;
    IF NOT EXISTS (
      SELECT FROM pg_proc p JOIN pg_depend d ON d.objid=p.oid
        AND d.classid='pg_proc'::regclass AND d.refclassid='pg_proc'::regclass
      WHERE p.oid=api AND d.refobjid=impl.oid AND NOT p.prosecdef AND impl.prosecdef
        AND p.proconfig @> ARRAY['search_path=""']
        AND p.provolatile=impl.provolatile
        AND pg_get_function_arguments(p.oid)=pg_get_function_arguments(impl.oid)
        AND pg_get_function_result(p.oid)=pg_get_function_result(impl.oid)
        AND has_function_privilege('authenticated',p.oid,'EXECUTE')
        AND has_function_privilege('service_role',p.oid,'EXECUTE')
        AND has_function_privilege('anon',p.oid,'EXECUTE')=(p.proname='get_public_fishing_trip')
    ) THEN RAISE EXCEPTION 'Invalid wrapper %',api; END IF;
  END LOOP;
  IF checked <> 29 THEN RAISE EXCEPTION 'Unexpected number of RPCs %',checked; END IF;

  FOREACH relation IN ARRAY ARRAY[
    'community.alerts','community.blocks','community.messages','community.reports',
    'community.deletion_requests',
    'public.push_outbox','public.push_subscriptions','public.trip_history_preferences','public.trip_invitations'
  ]::regclass[] LOOP
    IF NOT EXISTS (SELECT FROM pg_policy p JOIN pg_class c ON c.oid=p.polrelid
                   WHERE c.oid=relation AND c.relrowsecurity AND NOT p.polpermissive
                     AND p.polname='rpc_only' AND p.polcmd='*'
                     AND pg_get_expr(p.polqual,c.oid)='false'
                     AND pg_get_expr(p.polwithcheck,c.oid)='false')
      OR has_table_privilege('anon',relation,'SELECT,INSERT,UPDATE,DELETE')
      OR has_table_privilege('authenticated',relation,'SELECT,INSERT,UPDATE,DELETE')
    THEN RAISE EXCEPTION 'Unexpected direct access %',relation; END IF;
  END LOOP;
  IF NOT EXISTS (SELECT FROM pg_extension WHERE extname='pg_net'
                 AND extnamespace='extensions'::regnamespace) THEN
    RAISE EXCEPTION 'Unexpected pg_net schema';
  END IF;
END
$contract$;
SET LOCAL ROLE anon;
SELECT count(*) FROM public.get_public_fishing_trip('00000000-0000-0000-0000-000000000000');
ROLLBACK;
