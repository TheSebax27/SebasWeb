-- Notas: categoría, etiqueta, favoritas y fijadas
-- Ejecutar en Supabase SQL Editor (no borra ni cambia las notas existentes)

ALTER TABLE notas ADD COLUMN IF NOT EXISTS categoria TEXT CHECK (categoria IN ('personal', 'trabajo', 'ideas'));
ALTER TABLE notas ADD COLUMN IF NOT EXISTS etiqueta  TEXT;
ALTER TABLE notas ADD COLUMN IF NOT EXISTS favorita  BOOLEAN NOT NULL DEFAULT FALSE;
ALTER TABLE notas ADD COLUMN IF NOT EXISTS fijada    BOOLEAN NOT NULL DEFAULT FALSE;
