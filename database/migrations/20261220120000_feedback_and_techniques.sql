BEGIN;

-- A skipped trip has no score, including reports submitted by older clients.
ALTER TABLE public.trip_feedback ALTER COLUMN rating DROP NOT NULL;
UPDATE public.trip_feedback SET rating = NULL, share_rating = false
WHERE NOT trip_happened AND (rating IS NOT NULL OR share_rating);
ALTER TABLE public.trip_feedback ADD CONSTRAINT feedback_rating_requires_trip
  CHECK (trip_happened = (rating IS NOT NULL) AND (trip_happened OR NOT share_rating));

CREATE OR REPLACE FUNCTION rpc_internal.submit_trip_feedback(p_trip_id uuid, p_trip_happened boolean, p_met_new_fisher boolean, p_would_repeat boolean, p_rating smallint, p_comment text DEFAULT NULL::text)
 RETURNS TABLE(feedback_id uuid, trip_id uuid, trip_happened boolean, met_new_fisher boolean, would_repeat boolean, rating smallint, comment text, submitted_at timestamp with time zone)
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO ''
AS $function$
DECLARE
  authenticated_user_id uuid := auth.uid();
  target_trip public.fishing_trips%ROWTYPE;
  normalized_comment text := NULLIF(btrim(p_comment), '');
  inserted_feedback public.trip_feedback%ROWTYPE;
BEGIN
  IF authenticated_user_id IS NULL OR NOT EXISTS (
    SELECT 1
    FROM public.app_users AS viewer
    WHERE viewer.id = authenticated_user_id
      AND viewer.status = 'active'
  ) THEN
    RAISE EXCEPTION 'Utente non autorizzato' USING ERRCODE = '42501';
  END IF;

  IF p_trip_id IS NULL
    OR p_trip_happened IS NULL
    OR p_met_new_fisher IS NULL
    OR p_would_repeat IS NULL
    OR (p_trip_happened AND p_rating IS NULL)
  THEN
    RAISE EXCEPTION 'Completa tutte le risposte obbligatorie' USING ERRCODE = '22023';
  END IF;

  IF NOT p_trip_happened THEN
    p_rating := NULL;
  ELSIF p_rating NOT BETWEEN 1 AND 5 THEN
    RAISE EXCEPTION 'La valutazione deve essere compresa tra 1 e 5' USING ERRCODE = '22023';
  END IF;

  IF char_length(COALESCE(normalized_comment, '')) > 1000 THEN
    RAISE EXCEPTION 'Il commento non può superare 1000 caratteri' USING ERRCODE = '22023';
  END IF;

  IF NOT p_trip_happened AND (p_met_new_fisher OR p_would_repeat) THEN
    RAISE EXCEPTION 'Se l’uscita non si è svolta, le risposte successive devono essere No' USING ERRCODE = '22023';
  END IF;

  SELECT trip.*
  INTO target_trip
  FROM public.fishing_trips AS trip
  WHERE trip.id = p_trip_id
  FOR UPDATE;

  IF NOT FOUND THEN
    RAISE EXCEPTION 'Uscita non trovata' USING ERRCODE = 'P0002';
  END IF;

  IF target_trip.status NOT IN ('confirmed', 'completed') THEN
    RAISE EXCEPTION 'Il feedback è disponibile solo per un’uscita confermata' USING ERRCODE = '22023';
  END IF;

  IF target_trip.ends_at > now() THEN
    RAISE EXCEPTION 'Il feedback sarà disponibile al termine dell’uscita' USING ERRCODE = '22023';
  END IF;

  IF target_trip.organizer_user_id <> authenticated_user_id
    AND NOT EXISTS (
      SELECT 1
      FROM public.trip_participants AS participant
      WHERE participant.trip_id = target_trip.id
        AND participant.user_id = authenticated_user_id
        AND participant.status IN ('confirmed', 'completed')
    )
  THEN
    RAISE EXCEPTION 'Non sei autorizzato a lasciare un feedback per questa uscita'
      USING ERRCODE = '42501';
  END IF;

  INSERT INTO public.trip_feedback (
    trip_id,
    author_user_id,
    trip_happened,
    met_new_fisher,
    would_repeat,
    rating,
    comment
  )
  VALUES (
    target_trip.id,
    authenticated_user_id,
    p_trip_happened,
    p_met_new_fisher,
    p_would_repeat,
    p_rating,
    normalized_comment
  )
  ON CONFLICT ON CONSTRAINT trip_feedback_trip_author_unique DO NOTHING
  RETURNING * INTO inserted_feedback;

  IF inserted_feedback.id IS NULL THEN
    RAISE EXCEPTION 'Hai già inviato il feedback per questa uscita' USING ERRCODE = '23505';
  END IF;

  IF target_trip.organizer_user_id = authenticated_user_id
    AND p_trip_happened
    AND target_trip.status = 'confirmed'
  THEN
    UPDATE public.fishing_trips
    SET
      status = 'completed',
      completed_at = COALESCE(completed_at, now()),
      version = version + 1
    WHERE id = target_trip.id;
  END IF;

  INSERT INTO public.app_events (event_type, actor_user_id, trip_id, payload)
  VALUES (
    'trip_feedback_submitted',
    authenticated_user_id,
    target_trip.id,
    jsonb_build_object(
      'trip_happened', p_trip_happened,
      'met_new_fisher', p_met_new_fisher,
      'would_repeat', p_would_repeat,
      'rating', p_rating
    )
  );

  RETURN QUERY
  SELECT
    inserted_feedback.id,
    inserted_feedback.trip_id,
    inserted_feedback.trip_happened,
    inserted_feedback.met_new_fisher,
    inserted_feedback.would_repeat,
    inserted_feedback.rating,
    inserted_feedback.comment,
    inserted_feedback.submitted_at;
END;
$function$;

-- Empty installations receive the full ordered catalog from the seed.
INSERT INTO public.fishing_techniques (slug, name, active, sort_order)
SELECT * FROM (VALUES
  ('pole-fishing', 'Pesca al colpo', true, 130),
  ('lake-trout', 'Trota lago', true, 140),
  ('stream-trout', 'Trota torrente', true, 150),
  ('black-bass', 'Pesca al black bass', true, 160),
  ('boat-fishing', 'Canna da natante', true, 170),
  ('long-casting', 'Long casting', true, 180),
  ('big-game', 'Big game', true, 190),
  ('shore-fishing', 'Canna da riva', true, 200),
  ('english-fishing', 'Pesca all’inglese', true, 210),
  ('bottom-fishing', 'Pesca a fondo (PAF)', true, 220),
  ('fixed-pole', 'Pesca con canna fissa', true, 230),
  ('beach-ledgering', 'Beach ledgering', true, 240),
  ('rock-fishing', 'Rock fishing', true, 250),
  ('light-rock-fishing', 'Light rock fishing (LRF)', true, 260),
  ('shore-jigging', 'Shore jigging', true, 270),
  ('vertical-jigging', 'Vertical jigging', true, 280),
  ('drifting', 'Drifting', true, 290),
  ('live-bait', 'Pesca con il vivo', true, 300),
  ('bombarda', 'Pesca con la bombarda', true, 310),
  ('sabiki', 'Pesca dalla barca con il sabiki', true, 320)
) AS additions(slug, name, active, sort_order)
WHERE EXISTS (SELECT FROM public.fishing_techniques)
ON CONFLICT (slug) DO UPDATE SET name = EXCLUDED.name, active = true, sort_order = EXCLUDED.sort_order;

COMMIT;
