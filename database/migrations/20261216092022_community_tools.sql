BEGIN;
CREATE SCHEMA community;
REVOKE ALL ON SCHEMA community FROM public, anon, authenticated;
GRANT USAGE ON SCHEMA community TO authenticated;

CREATE TABLE community.blocks (
  owner_id uuid REFERENCES public.app_users ON DELETE CASCADE,
  target_id uuid REFERENCES public.app_users ON DELETE CASCADE,
  PRIMARY KEY(owner_id,target_id), CHECK(owner_id <> target_id)
);
CREATE INDEX blocks_target ON community.blocks(target_id);
CREATE TABLE community.reports (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  owner_id uuid NOT NULL REFERENCES public.app_users ON DELETE CASCADE,
  target_id uuid NOT NULL REFERENCES public.app_users ON DELETE CASCADE,
  trip_id uuid NOT NULL REFERENCES public.fishing_trips ON DELETE CASCADE,
  reason text NOT NULL CHECK (char_length(reason) BETWEEN 5 AND 500),
  created_at timestamptz NOT NULL DEFAULT now(),
  resolved_at timestamptz, CHECK(owner_id <> target_id)
);
CREATE UNIQUE INDEX one_open_report ON community.reports(owner_id,target_id,trip_id) WHERE resolved_at IS NULL;
CREATE INDEX reports_recent ON community.reports(owner_id,created_at);
CREATE INDEX reports_target ON community.reports(target_id);
CREATE INDEX reports_trip ON community.reports(trip_id);
CREATE TABLE community.messages (
  id bigint GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
  trip_id uuid NOT NULL REFERENCES public.fishing_trips ON DELETE CASCADE,
  author_id uuid NOT NULL REFERENCES public.app_users ON DELETE CASCADE,
  body text NOT NULL CHECK (char_length(body) BETWEEN 1 AND 500),
  sent_at timestamptz NOT NULL DEFAULT clock_timestamp()
);
CREATE INDEX chat_recent ON community.messages(trip_id,id DESC);
CREATE INDEX chat_rate ON community.messages(author_id,sent_at);
CREATE INDEX chat_expiry ON community.messages(sent_at);
CREATE TABLE community.alerts (
  user_id uuid PRIMARY KEY REFERENCES public.app_users ON DELETE CASCADE,
  last_sent timestamptz,
  enabled boolean NOT NULL DEFAULT false
);
-- Deny direct table access even if a future API exposes this schema.
ALTER TABLE community.blocks ENABLE ROW LEVEL SECURITY;
ALTER TABLE community.reports ENABLE ROW LEVEL SECURITY;
ALTER TABLE community.messages ENABLE ROW LEVEL SECURITY;
ALTER TABLE community.alerts ENABLE ROW LEVEL SECURITY;
REVOKE ALL ON ALL TABLES IN SCHEMA community FROM public, anon, authenticated;

CREATE FUNCTION community.blocked(a uuid,b uuid) RETURNS boolean
LANGUAGE sql STABLE SET search_path='' AS $$
  SELECT EXISTS (SELECT FROM community.blocks
    WHERE (owner_id=a AND target_id=b) OR (owner_id=b AND target_id=a))
$$;

CREATE FUNCTION community.check_contact() RETURNS trigger
LANGUAGE plpgsql SECURITY DEFINER SET search_path='' AS $$
DECLARE host uuid;
BEGIN
  IF TG_TABLE_NAME='trip_invitations' THEN
    IF community.blocked(NEW.inviter_user_id,NEW.invitee_user_id) THEN
      RAISE EXCEPTION 'Invito non disponibile' USING ERRCODE='42501';
    END IF;
  ELSIF NEW.status IN ('requested','accepted') THEN
    SELECT organizer_user_id INTO host FROM public.fishing_trips WHERE id=NEW.trip_id;
    IF community.blocked(host,NEW.user_id) THEN
      RAISE EXCEPTION 'Richiesta non disponibile' USING ERRCODE='42501';
    END IF;
  END IF;
  RETURN NEW;
END $$;
CREATE TRIGGER check_contact BEFORE INSERT OR UPDATE OF status ON public.trip_participants
FOR EACH ROW EXECUTE FUNCTION community.check_contact();
CREATE TRIGGER check_contact BEFORE INSERT OR UPDATE ON public.trip_invitations
FOR EACH ROW EXECUTE FUNCTION community.check_contact();

CREATE FUNCTION community.notify_matches() RETURNS trigger
LANGUAGE plpgsql SECURITY DEFINER SET search_path='' AS $$
BEGIN
  IF NEW.status <> 'open' OR NEW.starts_at<=now() OR NEW.hidden_by_admin_at IS NOT NULL THEN RETURN NEW; END IF;
  IF TG_OP='UPDATE' AND OLD.status <> 'draft' THEN RETURN NEW; END IF;
  -- Atomic reservation prevents duplicate pushes from concurrent publications.
  WITH recipients AS (
    UPDATE community.alerts a SET last_sent=now()
    FROM public.fisher_profiles p JOIN public.app_users u ON u.id=p.user_id
    JOIN public.user_fishing_techniques t ON t.user_id=p.user_id
    WHERE a.user_id=p.user_id AND a.enabled AND u.status='active' AND p.completed_at IS NOT NULL
      AND u.id<>NEW.organizer_user_id AND p.province_code=NEW.province_code
      AND p.water_type IN ('both',NEW.water_type) AND t.technique_id=NEW.technique_id
      AND (a.last_sent IS NULL OR a.last_sent<now()-interval '24 hours')
      AND NOT community.blocked(u.id,NEW.organizer_user_id)
    RETURNING a.user_id
  )
  INSERT INTO public.notifications(user_id,trip_id,notification_type,payload,dedupe_key)
    SELECT user_id,NEW.id,'trip_match',jsonb_build_object('trip_title',NEW.title),
      'match:'||NEW.id||':'||user_id FROM recipients ON CONFLICT DO NOTHING;
  RETURN NEW;
END $$;
CREATE TRIGGER notify_matches AFTER INSERT OR UPDATE OF status ON public.fishing_trips
FOR EACH ROW EXECUTE FUNCTION community.notify_matches();

CREATE FUNCTION community.action(p_action text,p_trip uuid,p_target uuid,p_text text)
RETURNS jsonb LANGUAGE plpgsql SECURITY DEFINER SET search_path='' AS $$
DECLARE me uuid := auth.uid(); host uuid; result jsonb;
BEGIN
  IF NOT EXISTS (SELECT FROM public.app_users WHERE id=me AND status='active') THEN
    RAISE EXCEPTION 'Accesso non disponibile' USING ERRCODE='42501';
  END IF;
  IF p_action='alerts' THEN
    IF p_text IN ('on','off') THEN
      INSERT INTO community.alerts(user_id,enabled) VALUES(me,p_text='on')
      ON CONFLICT(user_id) DO UPDATE SET enabled=excluded.enabled;
    END IF;
    RETURN to_jsonb(EXISTS(SELECT FROM community.alerts WHERE user_id=me AND enabled));
  ELSIF p_action='unblock' THEN
    DELETE FROM community.blocks WHERE owner_id=me AND target_id=p_target;
    RETURN 'true';
  ELSIF p_action='blocks' THEN
    SELECT jsonb_agg(jsonb_build_object('id',u.id,'name',u.display_name)) INTO result
      FROM community.blocks b JOIN public.app_users u ON u.id=b.target_id WHERE b.owner_id=me;
    RETURN coalesce(result,'[]');
  ELSIF p_action IN ('reports','resolve') AND public.current_user_is_admin() THEN
    IF p_action='resolve' THEN
      UPDATE community.reports SET resolved_at=now() WHERE id=p_target AND resolved_at IS NULL;
    END IF;
    SELECT jsonb_agg(r) INTO result FROM (
      SELECT x.id,x.trip_id,x.target_id,u.display_name AS name,x.reason,x.created_at
      FROM community.reports x JOIN public.app_users u ON u.id=x.target_id
      WHERE x.resolved_at IS NULL ORDER BY x.created_at LIMIT 100
    ) r;
    RETURN coalesce(result,'[]');
  ELSIF p_action='preferences' THEN
    SELECT jsonb_build_object('displayName',u.display_name,'municipalityName',p.municipality_name,
      'provinceCode',p.province_code,'skillLevel',coalesce(p.skill_level,''),
      'waterType',coalesce(p.water_type,''),'travelRadiusKm',coalesce(p.travel_radius_km::text,''),
      'techniqueIds',ARRAY(SELECT technique_id FROM public.user_fishing_techniques WHERE user_id=me))
    INTO result FROM public.fisher_profiles p JOIN public.app_users u ON p.user_id=u.id WHERE p.user_id=me;
    RETURN result;
  ELSIF p_action='summaries' THEN
    SELECT jsonb_agg(r) INTO result FROM (
      SELECT t.id, count(*) FILTER(WHERE p.status='requested') AS pending,
        count(*) FILTER(WHERE p.status='accepted') AS accepted
      FROM public.fishing_trips t JOIN public.trip_participants p ON p.trip_id=t.id
      WHERE t.organizer_user_id=me AND t.status='open' AND t.ends_at>now() GROUP BY t.id
    ) r;
    RETURN coalesce(result,'[]');
  ELSIF p_action IN ('chat','send') THEN
    IF NOT EXISTS (SELECT FROM public.fishing_trips t WHERE t.id=p_trip AND t.status='confirmed'
      AND t.hidden_by_admin_at IS NULL AND t.ends_at>clock_timestamp()
      AND (t.organizer_user_id=me OR EXISTS (SELECT FROM public.trip_participants p
        WHERE p.trip_id=t.id AND p.user_id=me AND p.status='confirmed'))) THEN
      RAISE EXCEPTION 'Chat non disponibile' USING ERRCODE='42501';
    END IF;
    IF p_action='send' THEN
      PERFORM pg_advisory_xact_lock(hashtextextended(me::text,1));
      IF p_text IS NULL OR p_text !~ '[^[:space:]]' OR length(p_text)>500 OR
         (SELECT count(*) FROM community.messages WHERE author_id=me AND sent_at>clock_timestamp()-interval '1 minute')>=10 THEN
        RAISE EXCEPTION 'Messaggio non valido o limite raggiunto' USING ERRCODE='22023';
      END IF;
      INSERT INTO community.messages(trip_id,author_id,body) VALUES(p_trip,me,btrim(p_text));
    END IF;
    SELECT jsonb_agg(m ORDER BY m.id) INTO result FROM (
      SELECT x.id,u.display_name AS name,x.author_id=me AS mine,x.body,x.sent_at
      FROM community.messages x JOIN public.app_users u ON u.id=x.author_id
      WHERE x.trip_id=p_trip AND u.status='active' AND NOT community.blocked(me,u.id)
        AND x.sent_at>now()-interval '30 days' ORDER BY x.id DESC LIMIT 50
    ) m;
    RETURN coalesce(result,'[]');
  END IF;

  -- Only visible organizers, applicants to one's own trip and fellow group members.
  SELECT organizer_user_id INTO host FROM public.fishing_trips t WHERE id=p_trip
    AND t.status<>'draft' AND t.hidden_by_admin_at IS NULL;
  IF host IS NULL OR p_target IS NULL OR p_target=me OR NOT (
    host=p_target OR EXISTS (
      SELECT FROM public.trip_participants p WHERE p.trip_id=p_trip AND p.user_id=p_target
        AND (host=me OR (p.status IN ('accepted','confirmed','completed') AND EXISTS (
          SELECT FROM public.trip_participants v WHERE v.trip_id=p_trip AND v.user_id=me
            AND v.status IN ('accepted','confirmed','completed')))))
  ) THEN RAISE EXCEPTION 'Profilo non disponibile' USING ERRCODE='42501'; END IF;
  IF p_action='block' THEN
    INSERT INTO community.blocks(owner_id,target_id) VALUES(me,p_target) ON CONFLICT DO NOTHING;
    RETURN 'true';
  ELSIF p_action='report' THEN
    PERFORM pg_advisory_xact_lock(hashtextextended(me::text,2));
    IF (SELECT count(*) FROM community.reports WHERE owner_id=me AND created_at>now()-interval '1 day')>=5 THEN
      RAISE EXCEPTION 'Limite segnalazioni raggiunto' USING ERRCODE='22023';
    END IF;
    INSERT INTO community.reports(owner_id,target_id,trip_id,reason)
      VALUES(me,p_target,p_trip,btrim(p_text)) ON CONFLICT DO NOTHING;
    RETURN 'true';
  ELSIF p_action='profile' THEN
    SELECT jsonb_build_object(
      'blocked', EXISTS(SELECT FROM community.blocks WHERE owner_id=me AND target_id=p_target),
      'level',p.skill_level,
      'techniques',(SELECT string_agg(f.name,', ' ORDER BY f.name) FROM public.user_fishing_techniques ut
        JOIN public.fishing_techniques f ON ut.technique_id=f.id WHERE ut.user_id=p_target),
      'organized',(SELECT count(*) FROM public.fishing_trips t WHERE t.organizer_user_id=p_target
        AND t.status='completed' AND t.hidden_by_admin_at IS NULL),
      'joined',(SELECT count(*) FROM public.trip_participants v JOIN public.fishing_trips t ON t.id=v.trip_id
        WHERE v.user_id=p_target AND v.status IN ('confirmed','completed') AND t.status='completed' AND t.hidden_by_admin_at IS NULL),
      'reviews',(SELECT count(*) FROM public.trip_feedback f JOIN public.fishing_trips t ON t.id=f.trip_id
        JOIN public.trip_participants v ON v.trip_id=t.id AND v.user_id=f.author_user_id
        WHERE t.organizer_user_id=p_target AND t.status='completed' AND t.hidden_by_admin_at IS NULL
          AND v.status IN ('confirmed','completed') AND f.trip_happened AND f.author_user_id<>p_target)
    ) INTO result FROM public.fisher_profiles p WHERE p.user_id=p_target;
    RETURN result;
  END IF;
  RAISE EXCEPTION 'Azione non disponibile' USING ERRCODE='42501';
END $$;
REVOKE EXECUTE ON ALL FUNCTIONS IN SCHEMA community FROM public, anon, authenticated;
GRANT EXECUTE ON FUNCTION community.action(text,uuid,uuid,text) TO authenticated;
CREATE FUNCTION public.community_action(p_action text,p_trip uuid DEFAULT NULL,p_target uuid DEFAULT NULL,p_text text DEFAULT NULL)
RETURNS jsonb LANGUAGE sql SECURITY INVOKER SET search_path='' AS $$
  SELECT community.action(p_action,p_trip,p_target,p_text)
$$;
REVOKE ALL ON FUNCTION public.community_action(text,uuid,uuid,text) FROM public, anon;
GRANT EXECUTE ON FUNCTION public.community_action(text,uuid,uuid,text) TO authenticated;

SELECT cron.schedule('community-retention','17 3 * * *',$job$
  DELETE FROM community.messages WHERE sent_at<now()-interval '30 days'
    OR trip_id IN (SELECT id FROM public.fishing_trips WHERE ends_at<now()-interval '1 day' OR status='cancelled');
  DELETE FROM community.reports WHERE resolved_at<now()-interval '90 days';
$job$);

CREATE OR REPLACE FUNCTION public.search_fishing_trips(p_province_code text DEFAULT NULL::text, p_zone text DEFAULT NULL::text, p_technique_id smallint DEFAULT NULL::smallint, p_water_type text DEFAULT NULL::text, p_starts_from timestamp with time zone DEFAULT NULL::timestamp with time zone, p_starts_before timestamp with time zone DEFAULT NULL::timestamp with time zone, p_limit integer DEFAULT 50)
 RETURNS TABLE(id uuid, public_code text, organizer_user_id uuid, organizer_name text, organizer_profile_photo_key text, title text, technique_id smallint, technique_name text, water_type text, starts_at timestamp with time zone, ends_at timestamp with time zone, end_precision text, province_code text, province_name text, public_zone text, max_participants smallint, available_places integer, participant_count integer, recommended_level text, description text, trip_type text)
 LANGUAGE plpgsql
 STABLE SECURITY DEFINER
 SET search_path TO ''
AS $function$
DECLARE
  authenticated_user_id uuid := auth.uid();
  normalized_zone text := NULLIF(lower(trim(p_zone)), '');
BEGIN
  IF authenticated_user_id IS NULL OR NOT EXISTS (
    SELECT 1 FROM public.app_users AS viewer
    WHERE viewer.id = authenticated_user_id AND viewer.status = 'active'
  ) THEN
    RAISE EXCEPTION 'Utente non autorizzato' USING ERRCODE = '42501';
  END IF;

  IF normalized_zone IS NOT NULL AND char_length(normalized_zone) > 80 THEN
    RAISE EXCEPTION 'Filtro zona non valido' USING ERRCODE = '22023';
  END IF;

  IF p_starts_from IS NOT NULL
     AND p_starts_before IS NOT NULL
     AND p_starts_before <= p_starts_from THEN
    RAISE EXCEPTION 'Intervallo data non valido' USING ERRCODE = '22023';
  END IF;

  RETURN QUERY
  SELECT
    trip.id,
    trip.public_code,
    trip.organizer_user_id,
    organizer.display_name,
    organizer_profile.profile_photo_key,
    trip.title,
    trip.technique_id,
    technique.name,
    trip.water_type,
    trip.starts_at,
    trip.ends_at,
    trip.end_precision,
    trip.province_code,
    province.name,
    trip.public_zone,
    trip.max_participants,
    GREATEST(trip.max_participants - 1 - reserved.reserved_places, 0)::integer,
    (1 + reserved.reserved_places)::integer,
    trip.recommended_level,
    trip.description,
    trip.trip_type
  FROM public.fishing_trips AS trip
  JOIN public.app_users AS organizer
    ON organizer.id = trip.organizer_user_id
   AND organizer.status = 'active'
  LEFT JOIN public.fisher_profiles AS organizer_profile
    ON organizer_profile.user_id = trip.organizer_user_id
  JOIN public.fishing_techniques AS technique
    ON technique.id = trip.technique_id
   AND technique.active
  JOIN public.provinces AS province
    ON province.code = trip.province_code
   AND province.region_code = 'LAZ'
   AND province.active
  LEFT JOIN LATERAL (
    SELECT count(*)::integer AS reserved_places
    FROM public.trip_participants AS participant
    WHERE participant.trip_id = trip.id
      AND participant.status IN ('accepted', 'confirmed', 'completed', 'no_show')
  ) AS reserved ON true
  WHERE trip.status = 'open'
    AND trip.hidden_by_admin_at IS NULL
    AND trip.starts_at >= GREATEST(now(), COALESCE(p_starts_from, now()))
    AND (p_starts_before IS NULL OR trip.starts_at < p_starts_before)
    AND (p_province_code IS NULL OR trip.province_code = upper(trim(p_province_code)))
    AND (normalized_zone IS NULL OR strpos(lower(trip.public_zone), normalized_zone) > 0)
    AND (p_technique_id IS NULL OR trip.technique_id = p_technique_id)
    AND (p_water_type IS NULL OR trip.water_type = p_water_type)
    AND reserved.reserved_places < trip.max_participants - 1
    AND NOT community.blocked(authenticated_user_id,trip.organizer_user_id)
  ORDER BY trip.starts_at ASC, trip.created_at ASC
  LIMIT LEAST(GREATEST(COALESCE(p_limit, 50), 1), 100);
END;
$function$;

COMMIT;
