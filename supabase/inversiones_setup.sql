-- Inversiones: compra y venta de divisas (ARQ u otra plataforma)
-- Ejecutar en Supabase SQL Editor
-- A diferencia de otras secciones, aquí cada usuario solo ve sus propios registros.

CREATE TABLE IF NOT EXISTS inversiones_operaciones (
  id          UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  usuario_id  UUID NOT NULL DEFAULT auth.uid() REFERENCES auth.users(id) ON DELETE CASCADE,
  tipo        TEXT NOT NULL CHECK (tipo IN ('compra', 'venta')),
  activo      TEXT NOT NULL,            -- lo que compras/vendes: USD, USDC, EUR...
  moneda      TEXT NOT NULL,            -- con qué pagas/cobras: COP, MXN...
  cantidad    NUMERIC(20,8) NOT NULL CHECK (cantidad > 0),
  precio      NUMERIC(20,8) NOT NULL CHECK (precio > 0),   -- moneda por 1 unidad de activo
  comision    NUMERIC(20,2) NOT NULL DEFAULT 0 CHECK (comision >= 0), -- en moneda
  plataforma  TEXT,
  motivo      TEXT,                     -- por qué hiciste la operación
  fecha       DATE NOT NULL DEFAULT CURRENT_DATE,
  creado_en   TIMESTAMPTZ DEFAULT NOW()
);

-- Precios actuales y reglas propias por par (activo/moneda)
CREATE TABLE IF NOT EXISTS inversiones_activos (
  id             UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  usuario_id     UUID NOT NULL DEFAULT auth.uid() REFERENCES auth.users(id) ON DELETE CASCADE,
  activo         TEXT NOT NULL,
  moneda         TEXT NOT NULL,
  precio_venta   NUMERIC(20,8) CHECK (precio_venta > 0),   -- lo que te pagan si vendes
  precio_compra  NUMERIC(20,8) CHECK (precio_compra > 0),  -- lo que te cuesta comprar
  objetivo       NUMERIC(20,8) CHECK (objetivo > 0),       -- precio para tomar ganancia
  limite         NUMERIC(20,8) CHECK (limite > 0),         -- precio para cortar pérdida
  actualizado_en TIMESTAMPTZ DEFAULT NOW(),
  UNIQUE (usuario_id, activo, moneda)
);

ALTER TABLE inversiones_operaciones ENABLE ROW LEVEL SECURITY;
ALTER TABLE inversiones_activos     ENABLE ROW LEVEL SECURITY;

CREATE POLICY "propias_inversiones_operaciones"
  ON inversiones_operaciones FOR ALL TO authenticated
  USING (usuario_id = auth.uid()) WITH CHECK (usuario_id = auth.uid());

CREATE POLICY "propias_inversiones_activos"
  ON inversiones_activos FOR ALL TO authenticated
  USING (usuario_id = auth.uid()) WITH CHECK (usuario_id = auth.uid());
