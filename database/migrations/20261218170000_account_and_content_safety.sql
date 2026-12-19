BEGIN;
SET LOCAL lock_timeout = '4s';

-- After a moderated trip is deleted the FK clears the target, preserving the audit.
ALTER TABLE public.admin_actions DROP CONSTRAINT admin_actions_target_check;
ALTER TABLE public.admin_actions ADD CONSTRAINT admin_actions_target_check CHECK (
  target_user_id IS NOT NULL OR target_trip_id IS NOT NULL OR action_type IN (
    'user_disabled','user_reenabled','user_deleted','trip_moderated_cancelled','trip_hidden','trip_restored'
  )
);
COMMENT ON CONSTRAINT admin_actions_target_check ON public.admin_actions
  IS 'Mantiene il registro anche quando il riferimento all’utente o all’uscita viene rimosso.';

-- One pending request per account. No copy of email, profile, or free-form reason.
CREATE TABLE community.deletion_requests (
  user_id uuid PRIMARY KEY REFERENCES public.app_users(id) ON DELETE CASCADE,
  id uuid NOT NULL UNIQUE DEFAULT gen_random_uuid(),
  requested_at timestamptz NOT NULL DEFAULT now()
);
ALTER TABLE community.deletion_requests ENABLE ROW LEVEL SECURITY;
REVOKE ALL ON community.deletion_requests FROM PUBLIC, anon, authenticated;
CREATE POLICY rpc_only ON community.deletion_requests AS RESTRICTIVE
  FOR ALL TO anon, authenticated USING (false) WITH CHECK (false);

CREATE FUNCTION rpc_internal.account_deletion(p_action text, p_request uuid DEFAULT NULL)
RETURNS jsonb LANGUAGE plpgsql SECURITY DEFINER SET search_path='' AS $$
DECLARE
  me uuid := auth.uid();
  who uuid;
  result jsonb;
BEGIN
  IF p_action IN ('pending','disable') THEN
    PERFORM private.require_current_admin();
    IF p_action='pending' THEN
      SELECT jsonb_agg(jsonb_build_object('id',r.id,'userId',u.id,'displayName',u.display_name,
        'requestedAt',r.requested_at,'status',u.status) ORDER BY r.requested_at)
      INTO result FROM community.deletion_requests r JOIN public.app_users u ON u.id=r.user_id;
      RETURN coalesce(result,'[]');
    END IF;
    -- Match the exact request, including after a withdrawal and resubmission.
    SELECT user_id INTO who FROM community.deletion_requests WHERE id=p_request;
    PERFORM 1 FROM public.app_users WHERE id=who AND status='active' FOR UPDATE;
    IF NOT FOUND OR NOT EXISTS (SELECT FROM community.deletion_requests WHERE id=p_request AND user_id=who)
      OR EXISTS (SELECT FROM public.user_roles WHERE user_id=who AND role='admin') THEN
      RAISE EXCEPTION 'Richiesta non disponibile' USING ERRCODE='42501';
    END IF;
    PERFORM rpc_internal.admin_set_user_status(who,'disabled','Cancellazione richiesta dal titolare');
    RETURN 'true';
  END IF;

  PERFORM 1 FROM public.app_users WHERE id=me AND status='active' FOR UPDATE;
  IF NOT FOUND OR p_action IS NULL OR p_action NOT IN ('status','request','withdraw')
    OR public.current_user_is_admin() THEN
    RAISE EXCEPTION 'Operazione non disponibile' USING ERRCODE='42501';
  END IF;
  IF p_action='request' THEN
    INSERT INTO community.deletion_requests(user_id) VALUES(me) ON CONFLICT(user_id) DO NOTHING;
  ELSIF p_action='withdraw' THEN
    DELETE FROM community.deletion_requests WHERE user_id=me AND id=p_request;
  END IF;
  SELECT jsonb_build_object('id',id,'requestedAt',requested_at) INTO result
    FROM community.deletion_requests WHERE user_id=me;
  RETURN result;
END $$;

CREATE FUNCTION public.account_deletion(p_action text, p_request uuid DEFAULT NULL)
RETURNS jsonb LANGUAGE sql SECURITY INVOKER SET search_path=''
BEGIN ATOMIC SELECT rpc_internal.account_deletion(p_action,p_request); END;

-- An expired chat message must not survive as a copy inside a report.
ALTER TABLE community.reports ADD COLUMN kind text NOT NULL DEFAULT 'user'
  CHECK (kind IN ('user','trip','message')), ADD COLUMN message_id bigint,
  ADD CONSTRAINT report_message_kind CHECK ((kind='message')=(message_id IS NOT NULL));
DROP INDEX community.one_open_report;
CREATE UNIQUE INDEX one_open_report ON community.reports(owner_id,target_id,trip_id,kind,coalesce(message_id,0))
  WHERE resolved_at IS NULL;

CREATE FUNCTION rpc_internal.content_safety(p_action text,p_trip uuid DEFAULT NULL,p_message bigint DEFAULT NULL,
  p_reason text DEFAULT NULL,p_report uuid DEFAULT NULL)
RETURNS jsonb LANGUAGE plpgsql SECURITY DEFINER SET search_path='' AS $$
DECLARE
  me uuid := auth.uid();
  author uuid;
  result jsonb;
  ticket community.reports%ROWTYPE;
BEGIN
  IF NOT EXISTS (SELECT FROM public.app_users WHERE id=me AND status='active') THEN
    RAISE EXCEPTION 'Accesso non disponibile' USING ERRCODE='42501';
  END IF;
  IF p_action IN ('list','remove') THEN
    PERFORM private.require_current_admin();
    IF p_action='remove' THEN
      SELECT * INTO ticket FROM community.reports WHERE id=p_report AND resolved_at IS NULL FOR UPDATE;
      IF NOT FOUND OR ticket.kind<>'message' THEN
        RAISE EXCEPTION 'Segnalazione non disponibile' USING ERRCODE='42501';
      END IF;
      DELETE FROM community.messages WHERE id=ticket.message_id AND trip_id=ticket.trip_id AND author_id=ticket.target_id;
      UPDATE community.reports SET resolved_at=now() WHERE id=ticket.id;
    END IF;
    SELECT jsonb_agg(r) INTO result FROM (
      SELECT x.id,x.trip_id,x.target_id,u.display_name AS name,x.reason,x.created_at,x.kind,
        t.title,t.hidden_by_admin_at IS NOT NULL AS hidden,m.body
      FROM community.reports x JOIN public.app_users u ON u.id=x.target_id
      JOIN public.fishing_trips t ON t.id=x.trip_id
      LEFT JOIN community.messages m ON m.id=x.message_id AND m.trip_id=t.id AND m.author_id=x.target_id
        AND m.sent_at>now()-interval '30 days' AND t.ends_at>now()-interval '1 day' AND t.status<>'cancelled'
      WHERE x.resolved_at IS NULL ORDER BY x.created_at,x.id LIMIT 100
    ) r;
    RETURN coalesce(result,'[]');
  END IF;

  IF p_action='trip' AND p_message IS NULL THEN
    SELECT organizer_user_id INTO author FROM public.fishing_trips
      WHERE id=p_trip AND status<>'draft' AND hidden_by_admin_at IS NULL;
  ELSIF p_action='message' THEN
    -- Reuse the chat's membership, visibility, blocking and last-50 checks.
    IF community.action('chat',p_trip,NULL,NULL) @> jsonb_build_array(jsonb_build_object('id',p_message,'mine',false)) THEN
      SELECT author_id INTO author FROM community.messages WHERE id=p_message AND trip_id=p_trip;
    END IF;
  END IF;
  IF author IS NULL OR author=me THEN
    RAISE EXCEPTION 'Contenuto non disponibile' USING ERRCODE='42501';
  END IF;
  IF p_reason IS NULL OR length(btrim(p_reason)) NOT BETWEEN 5 AND 500 OR p_reason !~ '[^[:space:]]' THEN
    RAISE EXCEPTION 'Motivazione non valida' USING ERRCODE='22023';
  END IF;
  PERFORM pg_advisory_xact_lock(hashtextextended(me::text,2));
  IF (SELECT count(*) FROM community.reports WHERE owner_id=me AND created_at>now()-interval '1 day')>=5 THEN
    RAISE EXCEPTION 'Limite segnalazioni raggiunto' USING ERRCODE='22023';
  END IF;
  INSERT INTO community.reports(owner_id,target_id,trip_id,reason,kind,message_id)
    VALUES(me,author,p_trip,btrim(p_reason),p_action,p_message) ON CONFLICT DO NOTHING;
  RETURN to_jsonb(FOUND);
END $$;

CREATE FUNCTION public.content_safety(p_action text,p_trip uuid DEFAULT NULL,p_message bigint DEFAULT NULL,
  p_reason text DEFAULT NULL,p_report uuid DEFAULT NULL)
RETURNS jsonb LANGUAGE sql SECURITY INVOKER SET search_path=''
BEGIN ATOMIC SELECT rpc_internal.content_safety(p_action,p_trip,p_message,p_reason,p_report); END;

REVOKE ALL ON FUNCTION public.account_deletion, rpc_internal.account_deletion,
  public.content_safety, rpc_internal.content_safety FROM PUBLIC, anon, authenticated, service_role;
GRANT EXECUTE ON FUNCTION public.account_deletion, rpc_internal.account_deletion,
  public.content_safety, rpc_internal.content_safety TO authenticated, service_role;
NOTIFY pgrst,'reload schema';
COMMIT;
