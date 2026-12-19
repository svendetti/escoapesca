-- Privileges, independent of the test users created by api_cycle.py.
BEGIN;
DO $$
DECLARE relation regclass; total integer:=0;
BEGIN
  FOR relation IN SELECT c.oid::regclass FROM pg_class c
    WHERE c.relnamespace='community'::regnamespace AND c.relkind='r' LOOP
    total:=total+1;
    IF NOT (SELECT relrowsecurity FROM pg_class WHERE oid=relation)
      OR has_table_privilege('authenticated',relation,'SELECT,INSERT,UPDATE,DELETE')
      OR has_table_privilege('anon',relation,'SELECT,INSERT,UPDATE,DELETE') THEN
      RAISE EXCEPTION 'Missing access boundary for %',relation;
    END IF;
  END LOOP;
  IF total<>5 THEN RAISE EXCEPTION 'Incomplete community schema'; END IF;
  IF has_function_privilege('anon','public.community_action(text,uuid,uuid,text)','EXECUTE')
    OR has_function_privilege('authenticated','community.blocked(uuid,uuid)','EXECUTE')
    OR NOT has_function_privilege('authenticated','public.community_action(text,uuid,uuid,text)','EXECUTE') THEN
    RAISE EXCEPTION 'Unexpected community grants';
  END IF;
  IF NOT EXISTS (SELECT FROM cron.job WHERE jobname='community-retention') THEN
    RAISE EXCEPTION 'Missing message retention schedule';
  END IF;
END $$;
ROLLBACK;
