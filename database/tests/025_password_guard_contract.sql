BEGIN;
DO $$
DECLARE
  target uuid := gen_random_uuid();
  address text := 'guard-' || target::text || '@example.invalid';
  ticket text;
  profile jsonb := '{"adult_confirmed":true,"privacy_accepted":true,"terms_accepted":true,
    "display_name":"QA Gate","province_code":"RM","municipality_name":"Roma","age_band":"25_34"}';
BEGIN
  IF has_function_privilege('anon','public.issue_password_approval(text,uuid)','EXECUTE')
    OR has_function_privilege('authenticated','public.issue_password_approval(text,uuid)','EXECUTE')
    OR NOT has_function_privilege('service_role','public.issue_password_approval(text,uuid)','EXECUTE')
    OR has_table_privilege('authenticated','private.password_approvals','SELECT,INSERT,UPDATE,DELETE')
    OR has_table_privilege('anon','private.password_approvals','SELECT,INSERT,UPDATE,DELETE')
  THEN RAISE EXCEPTION 'Password guard privilege regression'; END IF;

  ticket := public.issue_password_approval(address,NULL);
  INSERT INTO auth.users(id, aud, role, email, encrypted_password, raw_user_meta_data)
  VALUES(target, 'authenticated','authenticated',address,'synthetic',
         profile || jsonb_build_object('_esco_password_ticket',ticket));
  IF EXISTS (SELECT FROM auth.users WHERE id=target AND raw_user_meta_data ? '_esco_password_ticket')
    THEN RAISE EXCEPTION 'Ticket persisted'; END IF;

  -- Simulate Auth writing the password and metadata in separate statements.
  ticket := public.issue_password_approval(NULL,target);
  UPDATE auth.users SET encrypted_password='changed' WHERE id=target;
  UPDATE auth.users SET raw_user_meta_data=profile || jsonb_build_object('_esco_password_ticket',ticket)
    WHERE id=target;
  SET CONSTRAINTS ALL IMMEDIATE;
  SET CONSTRAINTS ALL DEFERRED;
  BEGIN
    UPDATE auth.users SET encrypted_password='replayed',
      raw_user_meta_data=profile || jsonb_build_object('_esco_password_ticket',ticket) WHERE id=target;
    SET CONSTRAINTS ALL IMMEDIATE;
    RAISE EXCEPTION 'Ticket reused';
  EXCEPTION WHEN insufficient_privilege THEN
    IF SQLERRM <> 'Password approval required' THEN RAISE; END IF;
  END;
  ticket := public.issue_password_approval(NULL,gen_random_uuid());
  BEGIN
    UPDATE auth.users SET encrypted_password='wrong-user',
      raw_user_meta_data=profile || jsonb_build_object('_esco_password_ticket',ticket) WHERE id=target;
    SET CONSTRAINTS ALL IMMEDIATE;
    RAISE EXCEPTION 'Ticket accepted for a different account';
  EXCEPTION WHEN insufficient_privilege THEN
    IF SQLERRM <> 'Password approval required' THEN RAISE; END IF;
  END;
  ticket := public.issue_password_approval(NULL,target);
  UPDATE private.password_approvals SET issued_at=clock_timestamp()-interval '1 minute'
    WHERE digest=sha256(convert_to(ticket,'UTF8'));
  BEGIN
    UPDATE auth.users SET encrypted_password='expired',
      raw_user_meta_data=profile || jsonb_build_object('_esco_password_ticket',ticket) WHERE id=target;
    SET CONSTRAINTS ALL IMMEDIATE;
    RAISE EXCEPTION 'Expired ticket accepted';
  EXCEPTION WHEN insufficient_privilege THEN
    IF SQLERRM <> 'Password approval required' THEN RAISE; END IF;
  END;
END $$;
ROLLBACK;
