-- Avisos por Telegram: estado de lo ya avisado + tarea cada minuto.
-- Ejecutar en Supabase SQL Editor DESPUÉS de inversiones_setup.sql y de desplegar vigilar-precios.

CREATE TABLE IF NOT EXISTS inversiones_alertas (
  usuario_id       UUID NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
  activo           TEXT NOT NULL,
  moneda           TEXT NOT NULL,
  objetivo_avisado NUMERIC(20,8),
  limite_avisado   NUMERIC(20,8),
  senal            TEXT,
  senal_en         TIMESTAMPTZ,
  serie            JSONB,
  serie_fecha      DATE,
  PRIMARY KEY (usuario_id, activo, moneda)
);
-- Sin políticas: solo la función (service_role) puede leerla o escribirla.
ALTER TABLE inversiones_alertas ENABLE ROW LEVEL SECURITY;

CREATE EXTENSION IF NOT EXISTS pg_cron;
CREATE EXTENSION IF NOT EXISTS pg_net;

-- 1) Cambia los dos valores y ejecútalo una sola vez. No guardes el archivo con el secreto real.
SELECT vault.create_secret('CAMBIA_POR_TU_CRON_SECRET', 'cron_secret');

-- 2) Cambia TU_PROJECT_REF.
SELECT cron.schedule('vigilar-precios', '* * * * *', $$
  SELECT net.http_post(
    url     := 'https://TU_PROJECT_REF.supabase.co/functions/v1/vigilar-precios',
    headers := jsonb_build_object(
      'Content-Type', 'application/json',
      'x-cron-secret', (SELECT decrypted_secret FROM vault.decrypted_secrets WHERE name = 'cron_secret')
    ),
    body    := '{}'::jsonb,
    timeout_milliseconds := 30000
  );
$$);

-- Para probar Telegram, ejecuta el mismo net.http_post con body := '{"prueba":true}'::jsonb
-- Para detener los avisos: SELECT cron.unschedule('vigilar-precios');
