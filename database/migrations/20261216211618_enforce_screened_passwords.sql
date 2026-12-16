BEGIN;
SET LOCAL lock_timeout = '4s';

-- No password, password hash or raw approval is persisted here. The only caller
-- allowed to issue approvals is a trusted service. The browser never gets one.
CREATE TABLE private.password_approvals (
  digest bytea PRIMARY KEY,
  subject bytea NOT NULL,
  issued_at timestamptz NOT NULL DEFAULT clock_timestamp(),
  used_by uuid,
  used_in xid8,
  applied boolean NOT NULL DEFAULT false
);
CREATE INDEX password_approvals_expiry ON private.password_approvals (issued_at);
CREATE INDEX password_approvals_subject ON private.password_approvals (subject);
CREATE INDEX password_approvals_transaction ON private.password_approvals (used_in, used_by);
ALTER TABLE private.password_approvals ENABLE ROW LEVEL SECURITY;
REVOKE ALL ON private.password_approvals FROM PUBLIC, anon, authenticated, service_role;
CREATE POLICY no_direct_access ON private.password_approvals AS RESTRICTIVE
  FOR ALL TO PUBLIC USING (false) WITH CHECK (false);

CREATE FUNCTION public.issue_password_approval(p_email text, p_user_id uuid)
RETURNS text LANGUAGE plpgsql SECURITY DEFINER SET search_path = '' AS $$
DECLARE
  ticket text := gen_random_uuid()::text || gen_random_uuid()::text;
  target bytea;
BEGIN
  IF (p_email IS NULL) = (p_user_id IS NULL) OR length(p_email)>320 THEN
    RAISE EXCEPTION 'Invalid approval target';
  END IF;
  target := sha256(convert_to(coalesce('user:' || p_user_id::text, 'signup:' || lower(btrim(p_email))), 'UTF8'));
  PERFORM pg_advisory_xact_lock(hashtextextended(encode(target,'hex'), 0));
  DELETE FROM private.password_approvals WHERE issued_at < clock_timestamp() - interval '10 minutes';
  IF (SELECT count(*) FROM private.password_approvals WHERE subject=target) >= 10 THEN
    RETURN NULL;
  END IF;
  INSERT INTO private.password_approvals(digest,subject)
  VALUES (sha256(convert_to(ticket,'UTF8')),target);
  RETURN ticket;
END;
$$;
REVOKE ALL ON FUNCTION public.issue_password_approval(text,uuid) FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.issue_password_approval(text,uuid) TO service_role;

-- Metadata is user-editable. It is only a transport for a random capability.
-- Consume it once, remove it before storage and bind it to this Auth transaction.
CREATE FUNCTION private.claim_password_approval()
RETURNS trigger LANGUAGE plpgsql SECURITY DEFINER SET search_path = '' AS $$
DECLARE
  ticket text := NEW.raw_user_meta_data ->> '_esco_password_ticket';
  target text;
BEGIN
  IF ticket IS NULL THEN RETURN NEW; END IF;
  NEW.raw_user_meta_data := NEW.raw_user_meta_data - '_esco_password_ticket';
  target := CASE WHEN TG_OP='INSERT' THEN 'signup:' || lower(btrim(NEW.email))
                 ELSE 'user:' || NEW.id::text END;
  UPDATE private.password_approvals
     SET used_by=NEW.id, used_in=pg_current_xact_id()
   WHERE digest=sha256(convert_to(ticket,'UTF8'))
     AND subject=sha256(convert_to(target,'UTF8'))
     AND used_in IS NULL AND issued_at > clock_timestamp() - interval '45 seconds';
  RETURN NEW;
END;
$$;
REVOKE ALL ON FUNCTION private.claim_password_approval() FROM PUBLIC, anon, authenticated, service_role;

-- Auth also copies registration metadata to identities. Do not retain the ticket.
CREATE FUNCTION private.scrub_password_ticket()
RETURNS trigger LANGUAGE plpgsql SECURITY INVOKER SET search_path = '' AS $$
BEGIN
  IF NEW.identity_data ? '_esco_password_ticket' THEN
    NEW.identity_data := NEW.identity_data - '_esco_password_ticket';
  END IF;
  RETURN NEW;
END;
$$;
REVOKE ALL ON FUNCTION private.scrub_password_ticket() FROM PUBLIC, anon, authenticated, service_role;
CREATE TRIGGER esco_scrub_password_ticket BEFORE INSERT OR UPDATE OF identity_data
  ON auth.identities FOR EACH ROW EXECUTE FUNCTION private.scrub_password_ticket();

CREATE TRIGGER esco_claim_password_approval BEFORE INSERT OR UPDATE OF raw_user_meta_data
  ON auth.users FOR EACH ROW EXECUTE FUNCTION private.claim_password_approval();
NOTIFY pgrst, 'reload schema';
COMMIT;
