BEGIN;

-- Keep the primary FK and the existing API for single-technique clients.
ALTER TABLE public.fishing_trips
  ADD COLUMN extra_technique_ids smallint[] NOT NULL DEFAULT '{}';
GRANT INSERT (extra_technique_ids), UPDATE (extra_technique_ids)
  ON public.fishing_trips TO authenticated;

CREATE FUNCTION private.validate_trip_techniques() RETURNS trigger
LANGUAGE plpgsql SET search_path = '' AS $$
BEGIN
  IF cardinality(NEW.extra_technique_ids) = 0 THEN RETURN NEW; END IF;
  IF array_ndims(NEW.extra_technique_ids) <> 1
     OR NEW.technique_id = ANY(NEW.extra_technique_ids)
     OR cardinality(NEW.extra_technique_ids) <> (
       SELECT count(*) FROM public.fishing_techniques f
       WHERE f.active AND f.id = ANY(NEW.extra_technique_ids)
     ) THEN
    RAISE EXCEPTION 'Scegli tecniche attive e diverse tra loro' USING ERRCODE = '22023';
  END IF;
  RETURN NEW;
END $$;
CREATE TRIGGER validate_trip_techniques BEFORE INSERT OR UPDATE OF technique_id, extra_technique_ids
ON public.fishing_trips FOR EACH ROW EXECUTE FUNCTION private.validate_trip_techniques();

CREATE FUNCTION private.trip_technique_names(main_name text, extras smallint[]) RETURNS text
LANGUAGE sql STABLE SET search_path = '' AS $$
  SELECT CASE WHEN cardinality(extras) = 0 THEN main_name ELSE
    concat_ws(', ', main_name, (SELECT string_agg(f.name, ', ' ORDER BY array_position(extras, f.id))
      FROM public.fishing_techniques f WHERE f.id = ANY(extras))) END
$$;
REVOKE ALL ON FUNCTION private.validate_trip_techniques(), private.trip_technique_names(text, smallint[])
  FROM PUBLIC, anon, authenticated;

-- Patch only known expressions. Preserve the existing signatures, visibility checks
-- and grants. Abort atomically if a previous definition has changed.
DO $$
DECLARE
  patch record;
  definition text;
BEGIN
  FOR patch IN SELECT * FROM (VALUES
    ('rpc_internal.search_fishing_trips', 'technique.name,', 'private.trip_technique_names(technique.name, trip.extra_technique_ids),'),
    ('rpc_internal.get_public_fishing_trip', 'technique.name,', 'private.trip_technique_names(technique.name, trip.extra_technique_ids),'),
    ('rpc_internal.list_my_trip_participations', 'technique.name,', 'private.trip_technique_names(technique.name, trip.extra_technique_ids),'),
    ('private.build_admin_dashboard_base', 'technique.name AS technique_name', 'private.trip_technique_names(technique.name, trip.extra_technique_ids) AS technique_name'),
    ('rpc_internal.search_fishing_trips', 'trip.technique_id = p_technique_id', '(trip.technique_id = p_technique_id OR p_technique_id = ANY(trip.extra_technique_ids))'),
    ('rpc_internal.list_trip_invite_candidates', 'selected.technique_id = selected_trip.technique_id', '(selected.technique_id = selected_trip.technique_id OR selected.technique_id = ANY(selected_trip.extra_technique_ids))'),
    ('community.notify_matches', 't.technique_id=NEW.technique_id', '(t.technique_id=NEW.technique_id OR t.technique_id=ANY(NEW.extra_technique_ids))'),
    ('private.log_fishing_trip_notification_event', 'NEW.technique_id, NEW.water_type', 'NEW.technique_id, NEW.extra_technique_ids, NEW.water_type'),
    ('private.log_fishing_trip_notification_event', 'OLD.technique_id, OLD.water_type', 'OLD.technique_id, OLD.extra_technique_ids, OLD.water_type')
  ) AS changes(routine, original, replacement) LOOP
    definition := pg_get_functiondef(patch.routine::regproc);
    IF cardinality(string_to_array(definition, patch.original)) IS DISTINCT FROM 2 THEN
      RAISE EXCEPTION 'Definizione inattesa in %', patch.routine;
    END IF;
    EXECUTE replace(definition, patch.original, patch.replacement);
  END LOOP;
END $$;

NOTIFY pgrst, 'reload schema';
COMMIT;
