BEGIN;

-- Activate only after the two matching public pages are served. Use the actual
-- transaction time, never backdate an acknowledgement to the editorial date.
LOCK TABLE public.legal_documents IN SHARE ROW EXCLUSIVE MODE;
DO $legal$
DECLARE
  revision constant text := '2026-12-19';
BEGIN
  IF EXISTS (SELECT FROM public.legal_documents WHERE retired_at IS NULL
             AND version NOT IN ('beta-0.1-2026-08-13',revision)) THEN
    RAISE EXCEPTION 'Unexpected active documents. Check the release order.';
  END IF;
  UPDATE public.legal_documents SET retired_at = now()
    WHERE version='beta-0.1-2026-08-13' AND retired_at IS NULL;
  INSERT INTO public.legal_documents(document_type,version,content_url,published_at)
    VALUES ('privacy',revision,'https://www.escoapesca.it/privacy-beta.html',now()),
           ('terms',revision,'https://www.escoapesca.it/termini.html',now())
    ON CONFLICT (document_type,version) DO NOTHING;
  IF (SELECT count(*) FROM public.legal_documents
      WHERE version=revision AND retired_at IS NULL AND published_at<=now()
        AND content_url=CASE document_type WHEN 'privacy' THEN 'https://www.escoapesca.it/privacy-beta.html'
          WHEN 'terms' THEN 'https://www.escoapesca.it/termini.html' END) <> 2 THEN
    RAISE EXCEPTION 'Both matching legal documents must be active.';
  END IF;
END;
$legal$;

COMMIT;
