BEGIN;
DO $test$
DECLARE
  target uuid := gen_random_uuid();
  address text := 'legal-' || target::text || '@example.invalid';
  profile jsonb := '{"adult_confirmed":true,"privacy_accepted":true,"terms_accepted":true,
    "display_name":"QA Legal","province_code":"RM","municipality_name":"Roma","age_band":"25_34"}';
BEGIN
  IF (SELECT count(*) FROM public.legal_documents WHERE retired_at IS NULL) <> 2 THEN
    RAISE EXCEPTION 'Expected two active documents';
  END IF;
  INSERT INTO auth.users(id,aud,role,email,encrypted_password,raw_user_meta_data)
  VALUES(target,'authenticated','authenticated',address,'synthetic',
    profile || jsonb_build_object('_esco_password_ticket',public.issue_password_approval(address,NULL)));
  SET CONSTRAINTS ALL IMMEDIATE;
  IF (SELECT count(DISTINCT d.document_type) FROM public.legal_acceptances a
      JOIN public.legal_documents d ON d.id=a.legal_document_id
      WHERE a.user_id=target AND d.retired_at IS NULL AND d.version=CASE d.document_type
        WHEN 'privacy' THEN '2026-12-22-r2' WHEN 'terms' THEN '2026-12-22' END) <> 2
     OR (SELECT count(*) FROM public.legal_acceptances WHERE user_id=target) <> 2 THEN
    RAISE EXCEPTION 'Incorrect registration revision';
  END IF;
END;
$test$;
ROLLBACK;
