ALTER TABLE trails
  ADD COLUMN IF NOT EXISTS suitable_activities TEXT[] NOT NULL DEFAULT '{}';
