BEGIN;

-- Bootstrap older installations only. Never reactivate a superseded revision.
INSERT INTO legal_documents (document_type, version, content_url, published_at)
SELECT doc.kind, 'beta-0.1-2026-08-13', doc.url, '2026-08-13T00:00:00Z'::timestamptz
FROM (VALUES
  ('privacy', 'https://www.escoapesca.it/privacy-beta.html'),
  ('terms', 'https://www.escoapesca.it/termini.html')
) AS doc(kind, url)
WHERE NOT EXISTS (SELECT FROM legal_documents WHERE document_type = doc.kind)
ON CONFLICT (document_type, version) DO NOTHING;

INSERT INTO provinces (code, name, region_code, region_name, active)
VALUES
  ('FR', 'Frosinone', 'LAZ', 'Lazio', true),
  ('LT', 'Latina', 'LAZ', 'Lazio', true),
  ('RI', 'Rieti', 'LAZ', 'Lazio', true),
  ('RM', 'Roma', 'LAZ', 'Lazio', true),
  ('VT', 'Viterbo', 'LAZ', 'Lazio', true)
ON CONFLICT (code) DO UPDATE
SET
  name = EXCLUDED.name,
  region_code = EXCLUDED.region_code,
  region_name = EXCLUDED.region_name,
  active = EXCLUDED.active;

INSERT INTO fishing_techniques (slug, name, active, sort_order)
VALUES
  ('surfcasting', 'Surfcasting', true, 10),
  ('spinning', 'Spinning', true, 20),
  ('bolognese', 'Bolognese', true, 30),
  ('feeder', 'Feeder', true, 40),
  ('carpfishing', 'Carpfishing', true, 50),
  ('ledgering', 'Ledgering', true, 60),
  ('trout-area', 'Trout Area', true, 70),
  ('fly-fishing', 'Pesca a mosca', true, 80),
  ('eging', 'Eging', true, 90),
  ('bolentino', 'Bolentino', true, 100),
  ('trolling', 'Traina', true, 110),
  ('kayak-fishing', 'Kayak fishing', true, 120),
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
  ('sabiki', 'Pesca dalla barca con il sabiki', true, 320),
  ('other', 'Altro', true, 999)
ON CONFLICT (slug) DO UPDATE
SET
  name = EXCLUDED.name,
  active = EXCLUDED.active,
  sort_order = EXCLUDED.sort_order;

INSERT INTO availability_slots (slug, label, category, active, sort_order)
VALUES
  ('weekdays', 'Giorni feriali', 'day', true, 10),
  ('weekend', 'Weekend', 'day', true, 20),
  ('morning', 'Mattina', 'time', true, 30),
  ('afternoon', 'Pomeriggio', 'time', true, 40),
  ('evening-night', 'Sera/notte', 'time', true, 50)
ON CONFLICT (slug) DO UPDATE
SET
  label = EXCLUDED.label,
  category = EXCLUDED.category,
  active = EXCLUDED.active,
  sort_order = EXCLUDED.sort_order;

COMMIT;
