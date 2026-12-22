BEGIN;

LOCK TABLE public.legal_documents IN SHARE ROW EXCLUSIVE MODE;
DO $legal$
BEGIN
  IF NOT EXISTS (SELECT FROM public.legal_documents WHERE document_type='terms'
      AND version='2026-12-22' AND retired_at IS NULL)
    OR NOT EXISTS (SELECT FROM public.legal_documents WHERE document_type='privacy'
      AND version IN ('2026-12-22-r2','2026-12-22-r3') AND retired_at IS NULL) THEN
    RAISE EXCEPTION 'Unexpected legal catalog. Check the release order.';
  END IF;
  UPDATE public.legal_documents SET retired_at=now()
    WHERE document_type='privacy' AND version='2026-12-22-r2' AND retired_at IS NULL;
  INSERT INTO public.legal_documents(document_type,version,content_url,published_at)
    VALUES ('privacy','2026-12-22-r3','https://www.escoapesca.it/privacy-beta.html',now())
    ON CONFLICT (document_type,version) DO NOTHING;
  IF (SELECT count(*) FROM public.legal_documents WHERE retired_at IS NULL) <> 2
    OR NOT EXISTS (SELECT FROM public.legal_documents WHERE document_type='privacy'
      AND version='2026-12-22-r3' AND retired_at IS NULL AND published_at<=now()
      AND content_url='https://www.escoapesca.it/privacy-beta.html') THEN
    RAISE EXCEPTION 'Privacy revision 3 is not active.';
  END IF;
END;
$legal$;

COMMIT;
