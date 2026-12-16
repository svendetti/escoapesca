BEGIN;
SET LOCAL lock_timeout = '4s';

-- Auth may update the password and metadata in separate statements. Both
-- must be in the same transaction. An unapproved password cannot commit.
CREATE FUNCTION private.require_password_approval()
RETURNS trigger LANGUAGE plpgsql SECURITY DEFINER SET search_path = '' AS $$
BEGIN
  IF nullif(NEW.encrypted_password,'') IS NULL OR
     (TG_OP='UPDATE' AND NEW.encrypted_password IS NOT DISTINCT FROM OLD.encrypted_password)
  THEN RETURN NEW; END IF;
  UPDATE private.password_approvals SET applied=true
   WHERE used_in=pg_current_xact_id() AND used_by=NEW.id AND NOT applied;
  IF NOT FOUND THEN
    RAISE EXCEPTION 'Password approval required' USING ERRCODE='42501';
  END IF;
  RETURN NEW;
END;
$$;
REVOKE ALL ON FUNCTION private.require_password_approval() FROM PUBLIC, anon, authenticated, service_role;

-- INSERT runs after esco_claim (alphabetical order), before any email is sent.
CREATE TRIGGER esco_require_signup_approval BEFORE INSERT ON auth.users
  FOR EACH ROW EXECUTE FUNCTION private.require_password_approval();
CREATE CONSTRAINT TRIGGER esco_require_password_approval AFTER UPDATE
  ON auth.users DEFERRABLE INITIALLY DEFERRED FOR EACH ROW
  WHEN (NEW.encrypted_password IS DISTINCT FROM OLD.encrypted_password)
  EXECUTE FUNCTION private.require_password_approval();
COMMIT;
