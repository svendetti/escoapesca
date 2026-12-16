BEGIN;
SET LOCAL lock_timeout = '3s';

-- pg_net is not relocatable. Keep responses and sequence continuity, never
-- discard queued work, never cascade, and fail atomically on dependencies.
DO $migration$
DECLARE
  installed text;
  previous_id bigint;
  was_called boolean;
BEGIN
  SELECT extversion INTO installed FROM pg_extension
    WHERE extname='pg_net' AND extnamespace='public'::regnamespace;
  IF installed IS NULL THEN RETURN; END IF;
  LOCK TABLE net.http_request_queue, net._http_response IN ACCESS EXCLUSIVE MODE;
  IF EXISTS (SELECT FROM net.http_request_queue) THEN
    RAISE EXCEPTION 'pg_net has pending work. Retry when the queue is empty.';
  END IF;
  SELECT last_value, is_called INTO previous_id, was_called FROM net.http_request_queue_id_seq;
  CREATE TEMP TABLE saved_net_responses ON COMMIT DROP AS TABLE net._http_response;
  DROP EXTENSION pg_net RESTRICT;
  CREATE EXTENSION pg_net WITH SCHEMA extensions;
  IF NOT EXISTS (SELECT FROM pg_extension WHERE extname='pg_net'
                 AND extversion=installed AND extnamespace='extensions'::regnamespace) THEN
    RAISE EXCEPTION 'Unexpected pg_net installation';
  END IF;
  INSERT INTO net._http_response SELECT * FROM pg_temp.saved_net_responses;
  PERFORM pg_catalog.setval('net.http_request_queue_id_seq', previous_id, was_called);
  IF (SELECT count(*) FROM net._http_response) <> (SELECT count(*) FROM pg_temp.saved_net_responses) THEN
    RAISE EXCEPTION 'pg_net response restore failed';
  END IF;
END
$migration$;
COMMIT;
