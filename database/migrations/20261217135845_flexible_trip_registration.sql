BEGIN;
SET LOCAL lock_timeout='5s';

-- Preserve the prior privacy choice for already confirmed groups. The
-- organizer can explicitly reopen them without changing anyone's status.
ALTER TABLE public.fishing_trips ADD COLUMN registration_closed boolean NOT NULL DEFAULT false;
UPDATE public.fishing_trips SET registration_closed=true
WHERE status='confirmed' AND starts_at>now();

-- Applies to the ordinary edit form too. Both reservations and changes to
-- capacity serialize on the same trip row.
CREATE FUNCTION private.check_capacity() RETURNS trigger
LANGUAGE plpgsql SECURITY DEFINER SET search_path='' AS $$
BEGIN
  IF NEW.max_participants < OLD.max_participants AND NEW.max_participants <= (
    SELECT count(*) FROM public.trip_participants AS p
    WHERE p.trip_id=OLD.id AND p.status IN ('accepted','confirmed','completed','no_show')
  ) THEN
    RAISE EXCEPTION 'Non puoi scendere sotto il numero di persone già nel gruppo' USING ERRCODE='23514';
  END IF;
  RETURN NEW;
END $$;
REVOKE ALL ON FUNCTION private.check_capacity() FROM PUBLIC, anon, authenticated, service_role;
CREATE TRIGGER validate_trip_capacity BEFORE UPDATE OF max_participants ON public.fishing_trips
FOR EACH ROW EXECUTE FUNCTION private.check_capacity();

CREATE FUNCTION rpc_internal.manage_trip_registration(
  p_trip_id uuid, p_closed boolean DEFAULT NULL, p_capacity integer DEFAULT NULL
) RETURNS TABLE(registration_closed boolean, max_participants smallint)
LANGUAGE plpgsql SECURITY DEFINER SET search_path='' AS $$
DECLARE
  target public.fishing_trips%ROWTYPE;
BEGIN
  SELECT t.* INTO target FROM public.fishing_trips t
  JOIN public.app_users u ON u.id=t.organizer_user_id AND u.status='active'
  WHERE t.id=p_trip_id AND t.organizer_user_id=auth.uid() AND t.status IN ('open','confirmed')
    AND t.starts_at>now() AND t.hidden_by_admin_at IS NULL
  FOR UPDATE OF t;
  IF NOT FOUND THEN
    RAISE EXCEPTION 'Uscita non trovata o non gestibile' USING ERRCODE='42501';
  END IF;
  IF (p_closed IS NULL AND p_capacity IS NULL) OR p_capacity NOT BETWEEN 2 AND 20 THEN
    RAISE EXCEPTION 'Scegli da 2 a 20 partecipanti, organizzatore incluso' USING ERRCODE='22023';
  END IF;
  UPDATE public.fishing_trips AS t
  SET registration_closed=coalesce(p_closed,t.registration_closed),
      max_participants=coalesce(p_capacity,t.max_participants),version=t.version+1
  WHERE t.id=target.id RETURNING t.registration_closed,t.max_participants INTO registration_closed,max_participants;
  RETURN NEXT;
END $$;
CREATE FUNCTION public.manage_trip_registration(
  p_trip_id uuid,p_closed boolean DEFAULT NULL,p_capacity integer DEFAULT NULL
) RETURNS TABLE(registration_closed boolean,max_participants smallint)
LANGUAGE sql SECURITY INVOKER SET search_path=''
BEGIN ATOMIC SELECT * FROM rpc_internal.manage_trip_registration($1,$2,$3); END;
REVOKE ALL ON FUNCTION public.manage_trip_registration(uuid,boolean,integer),
  rpc_internal.manage_trip_registration(uuid,boolean,integer) FROM PUBLIC,anon,authenticated,service_role;
GRANT EXECUTE ON FUNCTION public.manage_trip_registration(uuid,boolean,integer),
  rpc_internal.manage_trip_registration(uuid,boolean,integer) TO authenticated,service_role;

-- Delete only the caller's own inbox items. Pending push work is removed
-- via push_outbox.notification_id ON DELETE CASCADE.
CREATE POLICY notifications_delete_own ON public.notifications FOR DELETE TO authenticated
  USING (user_id=(SELECT auth.uid()));
GRANT DELETE ON public.notifications TO authenticated;

CREATE OR REPLACE FUNCTION rpc_internal.set_my_trip_history_hidden(p_trip_id uuid, p_hidden boolean)
 RETURNS TABLE(trip_id uuid, hidden boolean, changed_at timestamp with time zone)
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO ''
AS $function$
DECLARE
  authenticated_user_id uuid := auth.uid();
  selected_trip public.fishing_trips%ROWTYPE;
  participation_status text;
  action_time timestamptz := clock_timestamp();
BEGIN
  IF authenticated_user_id IS NULL OR NOT EXISTS (
    SELECT 1 FROM public.app_users AS app_user
    WHERE app_user.id = authenticated_user_id
      AND app_user.status = 'active'
  ) THEN
    RAISE EXCEPTION 'Utente non autorizzato' USING ERRCODE = '42501';
  END IF;

  SELECT trip.* INTO selected_trip
  FROM public.fishing_trips AS trip
  WHERE trip.id = p_trip_id;

  IF NOT FOUND THEN
    RAISE EXCEPTION 'Uscita non trovata' USING ERRCODE = 'P0002';
  END IF;

  SELECT participant.status INTO participation_status
  FROM public.trip_participants AS participant
  WHERE participant.trip_id = p_trip_id
    AND participant.user_id = authenticated_user_id;

  IF selected_trip.organizer_user_id <> authenticated_user_id
     AND participation_status IS NULL THEN
    RAISE EXCEPTION 'Non puoi gestire questa uscita nel tuo storico' USING ERRCODE = '42501';
  END IF;

  IF COALESCE(p_hidden, false)
     AND selected_trip.ends_at > now()
     AND selected_trip.status NOT IN ('completed', 'cancelled')
     AND COALESCE(participation_status, '') NOT IN ('rejected', 'cancelled', 'completed', 'no_show') THEN
    RAISE EXCEPTION 'Puoi nascondere solo uscite concluse o non più attive' USING ERRCODE = '22023';
  END IF;

  IF COALESCE(p_hidden, false) THEN
    INSERT INTO public.trip_history_preferences (user_id, trip_id, hidden_at)
    VALUES (authenticated_user_id, p_trip_id, action_time)
    ON CONFLICT ON CONSTRAINT trip_history_preferences_pkey
    DO UPDATE SET hidden_at = EXCLUDED.hidden_at;
  ELSE
    DELETE FROM public.trip_history_preferences AS preference
    WHERE preference.user_id = authenticated_user_id
      AND preference.trip_id = p_trip_id;
  END IF;

  RETURN QUERY SELECT p_trip_id, COALESCE(p_hidden, false), action_time;
END;
$function$;

CREATE OR REPLACE FUNCTION rpc_internal.confirm_fishing_trip(p_trip_id uuid)
 RETURNS TABLE(trip_status text, confirmed_at timestamp with time zone, confirmed_participant_count integer)
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO ''
AS $function$
DECLARE
  authenticated_user_id uuid := auth.uid();
  current_trip_status text;
  trip_starts_at timestamptz;
  existing_confirmed_at timestamptz;
  accepted_count integer;
  confirmation_timestamp timestamptz := now();
BEGIN
  IF authenticated_user_id IS NULL THEN
    RAISE EXCEPTION 'Sessione non valida' USING ERRCODE = '42501';
  END IF;

  SELECT trip.status, trip.starts_at, trip.confirmed_at
  INTO current_trip_status, trip_starts_at, existing_confirmed_at
  FROM public.fishing_trips AS trip
  JOIN public.app_users AS organizer
    ON organizer.id = trip.organizer_user_id
  WHERE trip.id = p_trip_id
    AND trip.organizer_user_id = authenticated_user_id
    AND organizer.status = 'active' AND trip.hidden_by_admin_at IS NULL
  FOR UPDATE OF trip;

  IF current_trip_status IS NULL THEN
    RAISE EXCEPTION 'Uscita non trovata o non gestibile'
      USING ERRCODE = '42501';
  END IF;

  IF current_trip_status = 'confirmed' THEN
    SELECT count(*)::integer
    INTO accepted_count
    FROM public.trip_participants AS participant
    WHERE participant.trip_id = p_trip_id
      AND participant.status = 'confirmed';

    RETURN QUERY
    SELECT current_trip_status, existing_confirmed_at, accepted_count;
    RETURN;
  END IF;

  IF current_trip_status <> 'open' OR trip_starts_at <= now() THEN
    RAISE EXCEPTION 'Questa uscita non può essere confermata'
      USING ERRCODE = '23514';
  END IF;

  SELECT count(*)::integer
  INTO accepted_count
  FROM public.trip_participants AS participant
  WHERE participant.trip_id = p_trip_id
    AND participant.status = 'accepted';

  IF accepted_count < 1 THEN
    RAISE EXCEPTION 'Accetta almeno un partecipante prima di confermare'
      USING ERRCODE = '23514';
  END IF;

  UPDATE public.trip_participants AS participant
  SET
    status = 'confirmed',
    confirmed_at = confirmation_timestamp,
    updated_at = confirmation_timestamp
  WHERE participant.trip_id = p_trip_id
    AND participant.status = 'accepted';

  UPDATE public.fishing_trips AS trip
  SET
    status = 'confirmed',
    confirmed_at = confirmation_timestamp,
    version = trip.version + 1,
    updated_at = confirmation_timestamp
  WHERE trip.id = p_trip_id;

  INSERT INTO public.app_events (
    event_type,
    actor_user_id,
    trip_id
  )
  VALUES (
    'trip_confirmed',
    authenticated_user_id,
    p_trip_id
  );

  RETURN QUERY
  SELECT 'confirmed'::text, confirmation_timestamp, accepted_count;
END;
$function$;

CREATE OR REPLACE FUNCTION rpc_internal.decide_trip_participation(p_participant_id uuid, p_decision text)
 RETURNS TABLE(participant_id uuid, participation_status text, decided_at timestamp with time zone)
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO ''
AS $function$
DECLARE
  authenticated_user_id uuid := auth.uid();
  selected_trip_id uuid;
  current_status text;
  trip_confirmed boolean;
  decision_status text;
  applicant_id uuid;
  selected_max_participants smallint;
  reserved_places integer;
  decision_timestamp timestamptz := now();
BEGIN
  IF authenticated_user_id IS NULL THEN
    RAISE EXCEPTION 'Sessione non valida' USING ERRCODE = '42501';
  END IF;

  IF p_decision IS NULL OR p_decision NOT IN ('accepted', 'rejected') THEN
    RAISE EXCEPTION 'Decisione non valida' USING ERRCODE = '22023';
  END IF;

  SELECT
    participant.trip_id,
    participant.status,
    trip.max_participants, trip.status='confirmed', participant.user_id
  INTO selected_trip_id, current_status, selected_max_participants, trip_confirmed, applicant_id
  FROM public.trip_participants AS participant
  JOIN public.fishing_trips AS trip
    ON trip.id = participant.trip_id
  JOIN public.app_users AS organizer
    ON organizer.id = trip.organizer_user_id
  WHERE participant.id = p_participant_id
    AND trip.organizer_user_id = authenticated_user_id
    AND trip.status IN ('open','confirmed') AND trip.hidden_by_admin_at IS NULL
    AND trip.starts_at > now()
    AND organizer.status = 'active'
  FOR UPDATE OF trip, participant;

  IF selected_trip_id IS NULL THEN
    RAISE EXCEPTION 'Richiesta non trovata o non gestibile'
      USING ERRCODE = '42501';
  END IF;

  decision_status := CASE WHEN trip_confirmed AND p_decision='accepted'
                          THEN 'confirmed' ELSE p_decision END;
  IF current_status = decision_status THEN
    RETURN QUERY
    SELECT
      p_participant_id,
      current_status,
      CASE current_status
        WHEN 'confirmed' THEN (SELECT confirmed_at FROM public.trip_participants WHERE id=p_participant_id)
        WHEN 'accepted' THEN (
          SELECT accepted_at
          FROM public.trip_participants
          WHERE id = p_participant_id
        )
        ELSE (
          SELECT rejected_at
          FROM public.trip_participants
          WHERE id = p_participant_id
        )
      END;
    RETURN;
  END IF;

  IF current_status <> 'requested' THEN
    RAISE EXCEPTION 'La richiesta è già stata elaborata'
      USING ERRCODE = '23514';
  END IF;

  IF p_decision = 'accepted' THEN
    IF community.blocked(authenticated_user_id,applicant_id) OR NOT EXISTS (
      SELECT 1 FROM public.app_users WHERE id=applicant_id AND status='active'
    ) THEN
      RAISE EXCEPTION 'Richiesta non disponibile' USING ERRCODE='42501';
    END IF;
    SELECT count(*)::integer
    INTO reserved_places
    FROM public.trip_participants AS reserved
    WHERE reserved.trip_id = selected_trip_id
      AND reserved.status IN ('accepted', 'confirmed', 'completed', 'no_show');

    IF reserved_places >= selected_max_participants - 1 THEN
      RAISE EXCEPTION 'Non ci sono più posti disponibili'
        USING ERRCODE = '23514';
    END IF;
  END IF;

  UPDATE public.trip_participants AS participant
  SET
    status = decision_status,
    confirmed_at = CASE WHEN decision_status='confirmed' THEN decision_timestamp ELSE participant.confirmed_at END,
    accepted_at = CASE
      WHEN p_decision = 'accepted' THEN decision_timestamp
      ELSE participant.accepted_at
    END,
    rejected_at = CASE
      WHEN p_decision = 'rejected' THEN decision_timestamp
      ELSE participant.rejected_at
    END,
    decided_by_user_id = authenticated_user_id,
    updated_at = decision_timestamp
  WHERE participant.id = p_participant_id;

  INSERT INTO public.app_events (
    event_type,
    actor_user_id,
    trip_id,
    participant_id
  )
  VALUES (
    CASE decision_status
      WHEN 'confirmed' THEN 'trip_confirmed'
      WHEN 'accepted' THEN 'participation_accepted'
      ELSE 'participation_rejected'
    END,
    authenticated_user_id,
    selected_trip_id,
    p_participant_id
  );

  RETURN QUERY
  SELECT p_participant_id, decision_status, decision_timestamp;
END;
$function$;

CREATE OR REPLACE FUNCTION private.process_app_event(p_event_id bigint)
 RETURNS void
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO ''
AS $function$
DECLARE
  selected_event public.app_events%ROWTYPE;
  organizer_id uuid;
  participant_user_id uuid;
  trip_title text;
  trip_code text;
  actor_name text;
  recipient_id uuid;
  notification_payload jsonb;
BEGIN
  SELECT event.* INTO selected_event
  FROM public.app_events AS event
  WHERE event.id = p_event_id
  FOR UPDATE;

  IF NOT FOUND OR selected_event.processed_at IS NOT NULL THEN RETURN; END IF;

  SELECT trip.organizer_user_id, trip.title, trip.public_code
  INTO organizer_id, trip_title, trip_code
  FROM public.fishing_trips AS trip
  WHERE trip.id = selected_event.trip_id;

  SELECT participant.user_id INTO participant_user_id
  FROM public.trip_participants AS participant
  WHERE participant.id = selected_event.participant_id;

  SELECT app_user.display_name INTO actor_name
  FROM public.app_users AS app_user
  WHERE app_user.id = selected_event.actor_user_id;

  notification_payload := jsonb_strip_nulls(jsonb_build_object(
    'trip_title', CASE WHEN trip_code IS NULL THEN trip_title ELSE format('%s · %s', trip_title, trip_code) END,
    'actor_name', actor_name
  ));

  IF selected_event.event_type IN ('participation_requested', 'participation_cancelled') THEN
    IF organizer_id IS NOT NULL AND organizer_id IS DISTINCT FROM selected_event.actor_user_id THEN
      INSERT INTO public.notifications (user_id, event_id, trip_id, notification_type, payload, dedupe_key)
      VALUES (organizer_id, selected_event.id, selected_event.trip_id, selected_event.event_type,
        notification_payload, format('event:%s:user:%s', selected_event.id, organizer_id))
      ON CONFLICT (dedupe_key) DO NOTHING;
    END IF;
  ELSIF selected_event.event_type IN ('participation_accepted', 'participation_rejected') THEN
    IF participant_user_id IS NOT NULL AND participant_user_id IS DISTINCT FROM selected_event.actor_user_id THEN
      INSERT INTO public.notifications (user_id, event_id, trip_id, notification_type, payload, dedupe_key)
      VALUES (participant_user_id, selected_event.id, selected_event.trip_id, selected_event.event_type,
        notification_payload, format('event:%s:user:%s', selected_event.id, participant_user_id))
      ON CONFLICT (dedupe_key) DO NOTHING;
    END IF;
  ELSIF selected_event.event_type IN (
    'trip_confirmed', 'trip_updated', 'trip_cancelled', 'trip_private_details_updated'
  ) THEN
    FOR recipient_id IN
      SELECT DISTINCT participant.user_id
      FROM public.trip_participants AS participant
      JOIN public.app_users AS app_user ON app_user.id = participant.user_id AND app_user.status = 'active'
      WHERE participant.trip_id = selected_event.trip_id
        AND (selected_event.event_type <> 'trip_confirmed' OR selected_event.participant_id IS NULL
             OR participant.id=selected_event.participant_id)
        AND participant.user_id IS DISTINCT FROM selected_event.actor_user_id
        AND (
          (selected_event.event_type IN ('trip_confirmed', 'trip_private_details_updated')
            AND participant.status IN ('confirmed', 'completed'))
          OR (selected_event.event_type IN ('trip_updated', 'trip_cancelled')
            AND participant.status IN ('requested', 'accepted', 'confirmed', 'completed'))
        )
    LOOP
      INSERT INTO public.notifications (user_id, event_id, trip_id, notification_type, payload, dedupe_key)
      VALUES (recipient_id, selected_event.id, selected_event.trip_id, selected_event.event_type,
        notification_payload, format('event:%s:user:%s', selected_event.id, recipient_id))
      ON CONFLICT (dedupe_key) DO NOTHING;
    END LOOP;
  ELSIF selected_event.event_type IN ('feedback_requested', 'feedback_reminder') THEN
    recipient_id := NULLIF(selected_event.payload ->> 'recipient_user_id', '')::uuid;
    IF recipient_id IS NOT NULL
      AND EXISTS (SELECT 1 FROM public.app_users AS app_user WHERE app_user.id = recipient_id AND app_user.status = 'active')
      AND NOT EXISTS (
        SELECT 1 FROM public.trip_feedback AS feedback
        WHERE feedback.trip_id = selected_event.trip_id AND feedback.author_user_id = recipient_id
      )
    THEN
      INSERT INTO public.notifications (user_id, event_id, trip_id, notification_type, payload, dedupe_key)
      VALUES (recipient_id, selected_event.id, selected_event.trip_id, selected_event.event_type,
        notification_payload, format('event:%s:user:%s', selected_event.id, recipient_id))
      ON CONFLICT (dedupe_key) DO NOTHING;
    END IF;
  END IF;

  UPDATE public.app_events AS event
  SET processed_at = clock_timestamp(), processing_attempts = event.processing_attempts + 1
  WHERE event.id = selected_event.id;
END;
$function$;

CREATE OR REPLACE FUNCTION rpc_internal.get_public_fishing_trip(p_trip_id uuid)
 RETURNS TABLE(id uuid, public_code text, title text, technique_name text, water_type text, starts_at timestamp with time zone, ends_at timestamp with time zone, end_precision text, province_code text, province_name text, public_zone text, public_meeting_point text, max_participants smallint, available_places integer, recommended_level text, description text, trip_type text, status text)
 LANGUAGE sql
 STABLE SECURITY DEFINER
 SET search_path TO ''
AS $function$
  SELECT
    trip.id,
    trip.public_code,
    trip.title,
    technique.name,
    trip.water_type,
    trip.starts_at,
    trip.ends_at,
    trip.end_precision,
    trip.province_code,
    province.name,
    trip.public_zone,
    CASE WHEN trip.trip_type = 'free' THEN trip.public_meeting_point ELSE NULL END,
    trip.max_participants,
    CASE
      WHEN trip.status IN ('open','confirmed') AND NOT trip.registration_closed AND trip.starts_at > now()
        THEN GREATEST(trip.max_participants - 1 - reserved.reserved_places, 0)::integer
      ELSE NULL
    END,
    trip.recommended_level,
    trip.description,
    trip.trip_type,
    trip.status
  FROM public.fishing_trips AS trip
  JOIN public.app_users AS organizer
    ON organizer.id = trip.organizer_user_id
   AND organizer.status = 'active'
  JOIN public.fishing_techniques AS technique
    ON technique.id = trip.technique_id
   AND technique.active
  JOIN public.provinces AS province
    ON province.code = trip.province_code
   AND province.active
  LEFT JOIN LATERAL (
    SELECT count(*)::integer AS reserved_places
    FROM public.trip_participants AS participant
    WHERE participant.trip_id = trip.id
      AND participant.status IN ('accepted', 'confirmed', 'completed', 'no_show')
  ) AS reserved ON true
  WHERE trip.id = p_trip_id
    AND trip.status <> 'draft'
    AND trip.hidden_by_admin_at IS NULL;
$function$;

CREATE OR REPLACE FUNCTION rpc_internal.get_trip_organizer_summary(p_trip_id uuid)
 RETURNS TABLE(user_id uuid, display_name text, profile_photo_key text)
 LANGUAGE plpgsql
 STABLE SECURITY DEFINER
 SET search_path TO ''
AS $function$
DECLARE
  authenticated_user_id uuid := auth.uid();
BEGIN
  IF authenticated_user_id IS NULL OR NOT EXISTS (
    SELECT 1 FROM public.app_users AS viewer
    WHERE viewer.id = authenticated_user_id AND viewer.status = 'active'
  ) THEN
    RAISE EXCEPTION 'Utente non autorizzato' USING ERRCODE = '42501';
  END IF;

  RETURN QUERY
  SELECT organizer.id, organizer.display_name, profile.profile_photo_key
  FROM public.fishing_trips AS trip
  JOIN public.app_users AS organizer
    ON organizer.id = trip.organizer_user_id
   AND organizer.status = 'active'
  LEFT JOIN public.fisher_profiles AS profile ON profile.user_id = organizer.id
  WHERE trip.id = p_trip_id
    AND (
      trip.organizer_user_id = authenticated_user_id
      OR (
        trip.hidden_by_admin_at IS NULL
        AND trip.status IN ('open','confirmed') AND NOT trip.registration_closed
        AND trip.starts_at > now()
      )
      OR EXISTS (
        SELECT 1 FROM public.trip_participants AS participant
        WHERE participant.trip_id = trip.id
          AND participant.user_id = authenticated_user_id
          AND participant.status IN ('accepted', 'confirmed', 'completed')
      )
    );
END;
$function$;

CREATE OR REPLACE FUNCTION rpc_internal.list_trip_invite_candidates(p_trip_id uuid, p_search text DEFAULT NULL::text, p_limit integer DEFAULT 24)
 RETURNS TABLE(user_id uuid, display_name text, municipality_name text, generic_zone text, skill_level text, water_type text, technique_names text[], already_invited boolean)
 LANGUAGE plpgsql
 STABLE SECURITY DEFINER
 SET search_path TO ''
AS $function$
DECLARE
  authenticated_user_id uuid := auth.uid();
  normalized_search text := NULLIF(btrim(COALESCE(p_search, '')), '');
  normalized_limit integer := LEAST(GREATEST(COALESCE(p_limit, 24), 1), 40);
  selected_trip public.fishing_trips%ROWTYPE;
BEGIN
  IF authenticated_user_id IS NULL THEN
    RAISE EXCEPTION 'Sessione non valida' USING ERRCODE = '42501';
  END IF;
  IF normalized_search IS NOT NULL AND char_length(normalized_search) > 80 THEN
    RAISE EXCEPTION 'La ricerca può contenere al massimo 80 caratteri' USING ERRCODE = '22001';
  END IF;

  SELECT trip.* INTO selected_trip
  FROM public.fishing_trips AS trip
  JOIN public.app_users AS organizer
    ON organizer.id = trip.organizer_user_id AND organizer.status = 'active'
  WHERE trip.id = p_trip_id
    AND trip.organizer_user_id = authenticated_user_id
    AND trip.status IN ('open','confirmed') AND NOT trip.registration_closed AND trip.hidden_by_admin_at IS NULL
    AND trip.starts_at > now();
  IF NOT FOUND THEN
    RAISE EXCEPTION 'Uscita non trovata o non gestibile' USING ERRCODE = '42501';
  END IF;

  RETURN QUERY
  SELECT
    app_user.id, app_user.display_name, profile.municipality_name,
    profile.generic_zone, profile.skill_level, profile.water_type,
    COALESCE(techniques.names, ARRAY[]::text[]), invitation.id IS NOT NULL
  FROM public.app_users AS app_user
  JOIN public.fisher_profiles AS profile
    ON profile.user_id = app_user.id AND profile.completed_at IS NOT NULL
  LEFT JOIN public.trip_invitations AS invitation
    ON invitation.trip_id = selected_trip.id AND invitation.invitee_user_id = app_user.id
  LEFT JOIN LATERAL (
    SELECT array_agg(technique.name ORDER BY technique.sort_order, technique.name) AS names
    FROM public.user_fishing_techniques AS selected
    JOIN public.fishing_techniques AS technique
      ON technique.id = selected.technique_id AND technique.active
    WHERE selected.user_id = app_user.id
  ) AS techniques ON true
  WHERE app_user.id <> authenticated_user_id
    AND app_user.status = 'active'
    AND NOT app_user.is_test
    AND NOT EXISTS (
      SELECT 1 FROM public.trip_participants AS participant
      WHERE participant.trip_id = selected_trip.id
        AND participant.user_id = app_user.id
        AND participant.status <> 'cancelled'
    )
    AND (
      normalized_search IS NULL
      OR app_user.display_name ILIKE '%' || normalized_search || '%'
      OR profile.municipality_name ILIKE '%' || normalized_search || '%'
      OR COALESCE(profile.generic_zone, '') ILIKE '%' || normalized_search || '%'
    )
  ORDER BY
    (invitation.id IS NOT NULL),
    (profile.province_code = selected_trip.province_code) DESC,
    (profile.water_type IN (selected_trip.water_type, 'both')) DESC,
    EXISTS (
      SELECT 1 FROM public.user_fishing_techniques AS selected
      WHERE selected.user_id = app_user.id AND selected.technique_id = selected_trip.technique_id
    ) DESC,
    app_user.display_name
  LIMIT normalized_limit;
END;
$function$;

CREATE OR REPLACE FUNCTION rpc_internal.send_trip_invitation(p_trip_id uuid, p_invitee_user_id uuid)
 RETURNS TABLE(invitation_id uuid, sent_now boolean)
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO ''
AS $function$
DECLARE
  authenticated_user_id uuid := auth.uid();
  selected_invitation_id uuid;
BEGIN
  IF authenticated_user_id IS NULL THEN
    RAISE EXCEPTION 'Sessione non valida' USING ERRCODE = '42501';
  END IF;
  PERFORM 1 FROM public.fishing_trips t
  WHERE t.id=p_trip_id AND t.organizer_user_id=authenticated_user_id FOR UPDATE;
  IF NOT EXISTS (
    SELECT 1 FROM public.fishing_trips AS trip
    JOIN public.app_users AS organizer
      ON organizer.id = trip.organizer_user_id AND organizer.status = 'active'
    WHERE trip.id = p_trip_id
      AND trip.organizer_user_id = authenticated_user_id
      AND trip.status IN ('open','confirmed') AND NOT trip.registration_closed AND trip.hidden_by_admin_at IS NULL
      AND trip.starts_at > now()
      AND (
        SELECT count(*) FROM public.trip_participants AS participant
        WHERE participant.trip_id = trip.id
          AND participant.status IN ('accepted', 'confirmed', 'completed', 'no_show')
      ) < trip.max_participants - 1
  ) THEN
    RAISE EXCEPTION 'Uscita non disponibile per nuovi inviti' USING ERRCODE = 'P0002';
  END IF;
  IF p_invitee_user_id = authenticated_user_id OR NOT EXISTS (
    SELECT 1 FROM public.app_users AS app_user
    JOIN public.fisher_profiles AS profile
      ON profile.user_id = app_user.id AND profile.completed_at IS NOT NULL
    WHERE app_user.id = p_invitee_user_id
      AND app_user.status = 'active'
      AND NOT app_user.is_test
  ) THEN
    RAISE EXCEPTION 'Utente non disponibile per l’invito' USING ERRCODE = 'P0002';
  END IF;
  IF EXISTS (
    SELECT 1 FROM public.trip_participants AS participant
    WHERE participant.trip_id = p_trip_id
      AND participant.user_id = p_invitee_user_id
      AND participant.status <> 'cancelled'
  ) THEN
    RAISE EXCEPTION 'L’utente ha già una partecipazione per questa uscita' USING ERRCODE = '23514';
  END IF;

  INSERT INTO public.trip_invitations (trip_id, inviter_user_id, invitee_user_id)
  VALUES (p_trip_id, authenticated_user_id, p_invitee_user_id)
  ON CONFLICT (trip_id, invitee_user_id) DO NOTHING
  RETURNING id INTO selected_invitation_id;

  IF selected_invitation_id IS NULL THEN
    SELECT invitation.id INTO selected_invitation_id
    FROM public.trip_invitations AS invitation
    WHERE invitation.trip_id = p_trip_id AND invitation.invitee_user_id = p_invitee_user_id;
    RETURN QUERY SELECT selected_invitation_id, false;
    RETURN;
  END IF;

  INSERT INTO public.app_events (event_type, actor_user_id, trip_id, payload)
  VALUES (
    'trip_invitation_sent', authenticated_user_id, p_trip_id,
    jsonb_build_object('recipient_user_id', p_invitee_user_id)
  );
  RETURN QUERY SELECT selected_invitation_id, true;
END;
$function$;

CREATE OR REPLACE FUNCTION rpc_internal.request_trip_participation(p_trip_id uuid, p_request_message text DEFAULT NULL::text)
 RETURNS TABLE(participant_id uuid, participation_status text, requested_at timestamp with time zone)
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO ''
AS $function$
DECLARE
  authenticated_user_id uuid := auth.uid();
  normalized_request_message text := NULLIF(btrim(COALESCE(p_request_message, '')), '');
  selected_participant_id uuid;
  selected_status text;
  selected_requested_at timestamptz;
BEGIN
  IF authenticated_user_id IS NULL THEN
    RAISE EXCEPTION 'Sessione non valida' USING ERRCODE = '42501';
  END IF;

  IF char_length(normalized_request_message) > 300 THEN
    RAISE EXCEPTION 'Il messaggio può contenere al massimo 300 caratteri'
      USING ERRCODE = '22001';
  END IF;

  IF NOT EXISTS (
    SELECT 1
    FROM public.app_users AS app_user
    JOIN public.fisher_profiles AS profile
      ON profile.user_id = app_user.id
    WHERE app_user.id = authenticated_user_id
      AND app_user.status = 'active'
      AND profile.completed_at IS NOT NULL
  ) THEN
    RAISE EXCEPTION 'Completa il profilo prima di partecipare'
      USING ERRCODE = '42501';
  END IF;

  PERFORM 1 FROM public.fishing_trips t
  WHERE t.id=p_trip_id AND t.organizer_user_id<>authenticated_user_id FOR UPDATE;
  IF NOT EXISTS (
    SELECT 1
    FROM public.fishing_trips AS trip
    WHERE trip.id = p_trip_id
      AND trip.organizer_user_id <> authenticated_user_id
      AND trip.status IN ('open','confirmed') AND NOT trip.registration_closed AND trip.hidden_by_admin_at IS NULL AND EXISTS (
        SELECT 1 FROM public.app_users host WHERE host.id=trip.organizer_user_id AND host.status='active'
      )
      AND trip.starts_at > now()
      AND (
        SELECT count(*)
        FROM public.trip_participants AS reserved
        WHERE reserved.trip_id = trip.id
          AND reserved.status IN ('accepted', 'confirmed', 'completed', 'no_show')
      ) < trip.max_participants - 1
  ) THEN
    RAISE EXCEPTION 'Uscita non disponibile per una nuova richiesta'
      USING ERRCODE = 'P0002';
  END IF;

  INSERT INTO public.trip_participants (
    trip_id,
    user_id,
    status,
    request_message
  )
  VALUES (
    p_trip_id,
    authenticated_user_id,
    'requested',
    normalized_request_message
  )
  ON CONFLICT (trip_id, user_id) DO UPDATE
  SET
    status = 'requested',
    request_message = normalized_request_message,
    requested_at = now(),
    cancelled_at = NULL,
    updated_at = now()
  WHERE public.trip_participants.status = 'cancelled'
  RETURNING id, status, public.trip_participants.requested_at
  INTO selected_participant_id, selected_status, selected_requested_at;

  IF selected_participant_id IS NULL THEN
    SELECT participant.id, participant.status, participant.requested_at
    INTO selected_participant_id, selected_status, selected_requested_at
    FROM public.trip_participants AS participant
    WHERE participant.trip_id = p_trip_id
      AND participant.user_id = authenticated_user_id;

    IF selected_status = 'requested' THEN
      RETURN QUERY
      SELECT selected_participant_id, selected_status, selected_requested_at;
      RETURN;
    END IF;

    RAISE EXCEPTION 'La richiesta non può essere inviata nello stato attuale'
      USING ERRCODE = '23514';
  END IF;

  INSERT INTO public.app_events (
    event_type,
    actor_user_id,
    trip_id,
    participant_id
  )
  VALUES (
    'participation_requested',
    authenticated_user_id,
    p_trip_id,
    selected_participant_id
  );

  RETURN QUERY
  SELECT selected_participant_id, selected_status, selected_requested_at;
END;
$function$;

-- Existing feedback was collected as private. Only participants choosing
-- to share their rating contribute to the organizer's aggregate score.
ALTER TABLE public.trip_feedback ADD COLUMN share_rating boolean NOT NULL DEFAULT false;
CREATE INDEX trip_feedback_public_rating_idx ON public.trip_feedback(trip_id)
  INCLUDE (rating, author_user_id) WHERE share_rating AND trip_happened;

CREATE FUNCTION rpc_internal.submit_rated_trip_feedback(
  p_trip_id uuid, p_trip_happened boolean, p_met_new_fisher boolean, p_would_repeat boolean,
  p_rating smallint, p_comment text DEFAULT NULL
) RETURNS TABLE(feedback_id uuid, trip_id uuid, trip_happened boolean, met_new_fisher boolean,
  would_repeat boolean, rating smallint, comment text, submitted_at timestamptz)
LANGUAGE plpgsql SECURITY DEFINER SET search_path='' AS $$
BEGIN
  IF p_trip_happened IS NOT TRUE OR NOT EXISTS (
    SELECT 1 FROM public.trip_participants p JOIN public.fishing_trips t ON t.id=p.trip_id
    WHERE p.trip_id=p_trip_id AND p.user_id=auth.uid() AND t.organizer_user_id<>auth.uid()
      AND p.status IN ('confirmed','completed') AND t.hidden_by_admin_at IS NULL
  ) THEN
    RAISE EXCEPTION 'Valutazione non consentita' USING ERRCODE='42501';
  END IF;
  RETURN QUERY SELECT * FROM rpc_internal.submit_trip_feedback(
    p_trip_id,p_trip_happened,p_met_new_fisher,p_would_repeat,p_rating,p_comment
  );
  UPDATE public.trip_feedback f SET share_rating=true WHERE f.trip_id=p_trip_id AND f.author_user_id=auth.uid();
END $$;
CREATE FUNCTION public.submit_rated_trip_feedback(
  p_trip_id uuid, p_trip_happened boolean, p_met_new_fisher boolean, p_would_repeat boolean,
  p_rating smallint, p_comment text DEFAULT NULL
) RETURNS TABLE(feedback_id uuid, trip_id uuid, trip_happened boolean, met_new_fisher boolean,
  would_repeat boolean, rating smallint, comment text, submitted_at timestamptz)
LANGUAGE sql SECURITY INVOKER SET search_path=''
BEGIN ATOMIC SELECT * FROM rpc_internal.submit_rated_trip_feedback($1,$2,$3,$4,$5,$6); END;
REVOKE ALL ON FUNCTION public.submit_rated_trip_feedback(uuid,boolean,boolean,boolean,smallint,text),
  rpc_internal.submit_rated_trip_feedback(uuid,boolean,boolean,boolean,smallint,text)
  FROM PUBLIC, anon, authenticated, service_role;
GRANT EXECUTE ON FUNCTION public.submit_rated_trip_feedback(uuid,boolean,boolean,boolean,smallint,text),
  rpc_internal.submit_rated_trip_feedback(uuid,boolean,boolean,boolean,smallint,text)
  TO authenticated, service_role;

-- Add the public status to discovery while retaining the same authenticated
-- invoker boundary and parameter defaults. No private fields are projected.
DROP FUNCTION public.search_fishing_trips(text,text,smallint,text,timestamptz,timestamptz,integer);
DROP FUNCTION rpc_internal.search_fishing_trips(text,text,smallint,text,timestamptz,timestamptz,integer);
CREATE OR REPLACE FUNCTION rpc_internal.search_fishing_trips(p_province_code text DEFAULT NULL::text, p_zone text DEFAULT NULL::text, p_technique_id smallint DEFAULT NULL::smallint, p_water_type text DEFAULT NULL::text, p_starts_from timestamp with time zone DEFAULT NULL::timestamp with time zone, p_starts_before timestamp with time zone DEFAULT NULL::timestamp with time zone, p_limit integer DEFAULT 50)
 RETURNS TABLE(id uuid, public_code text, organizer_user_id uuid, organizer_name text, organizer_profile_photo_key text, title text, technique_id smallint, technique_name text, water_type text, starts_at timestamp with time zone, ends_at timestamp with time zone, end_precision text, province_code text, province_name text, public_zone text, max_participants smallint, available_places integer, participant_count integer, recommended_level text, description text, trip_type text, trip_status text, my_participation_status text, organizer_stars numeric, organizer_votes integer)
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
    trip.trip_type, trip.status,
    (SELECT mine.status FROM public.trip_participants AS mine
      WHERE mine.trip_id=trip.id AND mine.user_id=authenticated_user_id),
    scores.stars, coalesce(scores.votes,0)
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
  LEFT JOIN (
    SELECT t.organizer_user_id, round(avg(f.rating),1) AS stars, count(*)::integer AS votes
    FROM public.trip_feedback f
    JOIN public.fishing_trips t ON t.id=f.trip_id
    JOIN public.app_users author ON author.id=f.author_user_id AND author.status='active' AND NOT author.is_test
    WHERE f.share_rating AND f.trip_happened AND t.status='completed' AND t.hidden_by_admin_at IS NULL
      AND f.author_user_id<>t.organizer_user_id
    GROUP BY t.organizer_user_id
  ) AS scores ON scores.organizer_user_id=trip.organizer_user_id
  LEFT JOIN LATERAL (
    SELECT count(*)::integer AS reserved_places
    FROM public.trip_participants AS participant
    WHERE participant.trip_id = trip.id
      AND participant.status IN ('accepted', 'confirmed', 'completed', 'no_show')
  ) AS reserved ON true
  WHERE trip.status IN ('open','confirmed') AND NOT trip.registration_closed
    AND trip.hidden_by_admin_at IS NULL
    AND trip.starts_at > now() AND trip.starts_at >= GREATEST(now(), COALESCE(p_starts_from, now()))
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

CREATE OR REPLACE FUNCTION public.search_fishing_trips(p_province_code text DEFAULT NULL::text, p_zone text DEFAULT NULL::text, p_technique_id smallint DEFAULT NULL::smallint, p_water_type text DEFAULT NULL::text, p_starts_from timestamp with time zone DEFAULT NULL::timestamp with time zone, p_starts_before timestamp with time zone DEFAULT NULL::timestamp with time zone, p_limit integer DEFAULT 50)
 RETURNS TABLE(id uuid, public_code text, organizer_user_id uuid, organizer_name text, organizer_profile_photo_key text, title text, technique_id smallint, technique_name text, water_type text, starts_at timestamp with time zone, ends_at timestamp with time zone, end_precision text, province_code text, province_name text, public_zone text, max_participants smallint, available_places integer, participant_count integer, recommended_level text, description text, trip_type text, trip_status text, my_participation_status text, organizer_stars numeric, organizer_votes integer)

 LANGUAGE sql STABLE SECURITY INVOKER SET search_path=''
 BEGIN ATOMIC SELECT * FROM rpc_internal.search_fishing_trips($1,$2,$3,$4,$5,$6,$7); END;
REVOKE ALL ON FUNCTION public.search_fishing_trips(text,text,smallint,text,timestamptz,timestamptz,integer), rpc_internal.search_fishing_trips(text,text,smallint,text,timestamptz,timestamptz,integer) FROM PUBLIC,anon,authenticated,service_role;
GRANT EXECUTE ON FUNCTION public.search_fishing_trips(text,text,smallint,text,timestamptz,timestamptz,integer), rpc_internal.search_fishing_trips(text,text,smallint,text,timestamptz,timestamptz,integer) TO authenticated,service_role;

-- Keep the existing single, batched Home query for both types of trips.
DO $batch$
DECLARE
  src text := pg_get_functiondef('community.action(text,uuid,uuid,text)'::regprocedure);
  before_clause text := $old$t.organizer_user_id=me AND t.status='open' AND t.ends_at>now() GROUP BY t.id$old$;
BEGIN
  IF strpos(src,before_clause)=0 THEN
    RAISE EXCEPTION 'Unexpected community summary definition';
  END IF;
  EXECUTE replace(src,before_clause,$new$t.organizer_user_id=me AND t.status IN ('open','confirmed')
        AND t.starts_at>now() AND t.hidden_by_admin_at IS NULL GROUP BY t.id$new$);
END
$batch$;

-- Aggregate in the existing admin-only call. No emails, message content,
-- delivery payloads or scheduler commands enter the analytics response.
CREATE OR REPLACE FUNCTION rpc_internal.get_admin_dashboard(p_limit integer DEFAULT 100)
RETURNS jsonb LANGUAGE plpgsql STABLE SECURITY DEFINER SET search_path=''
AS $$
DECLARE
  dashboard jsonb;
  control jsonb;
BEGIN
  PERFORM private.require_current_admin();
  dashboard := private.build_admin_dashboard_base(p_limit);
  WITH members AS MATERIALIZED (
    SELECT id,created_at FROM public.app_users WHERE NOT is_test
  ), outings AS MATERIALIZED (
    SELECT t.id,t.organizer_user_id,t.created_at,t.completed_at,t.status
    FROM public.fishing_trips t JOIN members m ON m.id=t.organizer_user_id
    WHERE t.status<>'draft'
  ), requests AS MATERIALIZED (
    SELECT p.user_id,p.requested_at FROM public.trip_participants p
    JOIN outings t ON t.id=p.trip_id JOIN members m ON m.id=p.user_id
    WHERE p.requested_at>=now()-interval '56 days'
  ), activity AS (
    SELECT id AS uid, created_at AS at_time FROM members
    UNION ALL SELECT organizer_user_id,created_at FROM outings
    UNION ALL SELECT user_id,requested_at FROM requests
    UNION ALL SELECT actor_user_id,occurred_at FROM public.app_events
      WHERE occurred_at>=now()-interval '56 days' AND event_type IN
        ('participation_accepted','participation_rejected','trip_confirmed','trip_updated',
        'trip_invitation_sent','trip_private_details_updated','participation_cancelled','trip_cancelled')
    UNION ALL SELECT author_user_id,submitted_at FROM public.trip_feedback WHERE submitted_at>=now()-interval '56 days'
    UNION ALL SELECT author_id,sent_at FROM community.messages WHERE sent_at>=now()-interval '56 days'
  ), engaged AS MATERIALIZED (
    SELECT DISTINCT m.id, floor(extract(epoch FROM (now()-a.at_time))/604800)::int AS ago
    FROM activity a JOIN members m ON m.id=a.uid
    WHERE a.at_time>now()-interval '1344 hours' AND a.at_time<=now()
  ), weeks AS (
    SELECT n,now()-n*interval '168 hours' AS until FROM generate_series(7,0,-1) n
  ), series AS (
    SELECT w.n,w.until,
      (SELECT count(*) FROM members m WHERE m.created_at<=w.until) AS registered,
      (SELECT count(*) FROM engaged e WHERE e.ago=w.n) AS active
    FROM weeks w
  ), deliveries AS (
    SELECT 'push' AS kind,status,updated_at,sent_at,next_attempt_at FROM public.push_outbox
    WHERE updated_at>=now()-interval '24 hours' OR status IN ('pending','retry','processing')
    UNION ALL
    SELECT 'email',status,updated_at,sent_at,next_attempt_at FROM public.email_outbox
    WHERE updated_at>=now()-interval '24 hours' OR status IN ('pending','retry','processing')
  ), health AS (
    SELECT name, EXISTS (SELECT 1 FROM cron.job j
      WHERE j.jobname='escoapesca-process-'||name||'-outbox' AND j.active) AS enabled,
      count(*) FILTER (WHERE d.status='failed') AS failed,
      count(*) FILTER (WHERE (d.status IN ('pending','retry') AND d.next_attempt_at<now()-interval '10 minutes')
        OR (d.status='processing' AND d.updated_at<now()-interval '10 minutes')) AS late,
      count(*) FILTER (WHERE d.status='sent' AND d.sent_at>=now()-interval '24 hours') AS sent
    FROM (VALUES ('push'),('email')) AS channel(name)
    LEFT JOIN deliveries d ON d.kind=channel.name GROUP BY name
  )
  SELECT jsonb_build_object(
    'as_of',now(),
    'weekly',(SELECT jsonb_agg(to_jsonb(s) ORDER BY s.n DESC) FROM series s),
    'active_ids',(SELECT coalesce(jsonb_agg(e.id),'[]'::jsonb) FROM engaged e
       JOIN jsonb_array_elements(dashboard->'users') u ON e.id=(u->>'id')::uuid WHERE e.ago=0),
    'published',(SELECT count(*) FROM outings WHERE created_at>now()-interval '168 hours'),
    'completed',(SELECT count(*) FROM outings WHERE completed_at>now()-interval '168 hours' AND status='completed'),
    'requests',(SELECT count(*) FROM requests WHERE requested_at>now()-interval '168 hours'),
    'reports',(SELECT count(*) FROM community.reports WHERE resolved_at IS NULL),
    'health',(SELECT jsonb_object_agg(name,to_jsonb(h)) FROM health h)
  ) INTO control;
  RETURN dashboard || jsonb_build_object(
    'control',control,
    'trips',(SELECT coalesce(jsonb_agg(item || jsonb_build_object(
        'hidden_by_admin_at',t.hidden_by_admin_at,'hidden_by_admin_reason',t.hidden_by_admin_reason,
        'completed_at',t.completed_at,'is_test',host.is_test) ORDER BY t.starts_at DESC),'[]'::jsonb)
      FROM jsonb_array_elements(dashboard->'trips') item
      JOIN public.fishing_trips t ON t.id=(item->>'id')::uuid
      JOIN public.app_users host ON host.id=t.organizer_user_id),
    'participations',(SELECT coalesce(jsonb_agg(item || jsonb_build_object(
        'is_test',host.is_test OR member.is_test) ORDER BY item->>'requested_at' DESC),'[]'::jsonb)
      FROM jsonb_array_elements(dashboard->'participations') item
      JOIN public.fishing_trips t ON t.id=(item->>'trip_id')::uuid
      JOIN public.app_users host ON host.id=t.organizer_user_id
      JOIN public.app_users member ON member.id=(item->>'user_id')::uuid)
  );
END $$;

NOTIFY pgrst,'reload schema';
COMMIT;
