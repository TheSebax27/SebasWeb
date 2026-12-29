/* Datos de mercado desde APIs públicas sin clave. Solo se envían códigos de moneda.
   Son tasas medias: NO son el precio de compra/venta de ARQ. */
import { useEffect, useState } from 'react';
import { fechaLocal } from './utils';

const CADA_MS = 10_000;
const CADA_CAMBIO_MS = 5_000;
const DIAS_HISTORIA = 180;
const EN_PARALELO = 12;
const CODIGO = /^[A-Z0-9]{2,10}$/;

/* ── Precios en vivo (Coinbase) ──────────────────────────── */
export interface Vivo { precio: number | null; hora: Date | null; error: boolean }

export const SIN_PRECIO: Vivo = { precio: null, hora: null, error: false };

/** Recibe pares "USD/COP". Consulta cada 10 s y al volver a la pestaña o recuperar la red. */
export function usePreciosVivos(pares: string[]): Record<string, Vivo> {
  const [estado, setEstado] = useState<Record<string, Vivo>>({});
  // Clave estable: el arreglo cambia en cada render aunque los pares sean los mismos.
  const clave = [...new Set(pares)].sort().join(',');

  useEffect(() => {
    let vigente = true;
    const lista = clave.split(',')
      .map(par => ({ par, activo: par.split('/')[0], moneda: par.split('/')[1] }))
      .filter(p => CODIGO.test(p.activo) && CODIGO.test(p.moneda ?? ''));

    async function consultar() {
      // Una sola petición por divisa, aunque se use con varias monedas.
      await Promise.all([...new Set(lista.map(p => p.activo))].map(async activo => {
        let tasas: Record<string, string> = {};
        try {
          const r = await fetch(`https://api.coinbase.com/v2/exchange-rates?currency=${activo}`, { cache: 'no-store' });
          tasas = (await r.json())?.data?.rates ?? {};
        } catch { /* sin red: se marca abajo */ }
        if (!vigente) return;
        setEstado(anterior => {
          const nuevo = { ...anterior };
          for (const p of lista.filter(x => x.activo === activo)) {
            const precio = Number(tasas[p.moneda]);
            // Si falla, conserva el último precio y avisa que no está al día.
            nuevo[p.par] = precio > 0
              ? { precio, hora: new Date(), error: false }
              : { ...(anterior[p.par] ?? SIN_PRECIO), error: true };
          }
          return nuevo;
        });
      }));
    }

    consultar();
    const id = window.setInterval(consultar, CADA_MS);
    document.addEventListener('visibilitychange', consultar);
    window.addEventListener('online', consultar);
    window.addEventListener('focus', consultar);
    return () => {
      vigente = false;
      window.clearInterval(id);
      document.removeEventListener('visibilitychange', consultar);
      window.removeEventListener('online', consultar);
      window.removeEventListener('focus', consultar);
    };
  }, [clave]);

  return estado;
}

/* ── Todas las tasas contra el dólar, en una sola petición ── */
export interface TasasVivas {
  tasas: Record<string, number>;
  inicio: Record<string, number>; // primera lectura, para mostrar el cambio
  hora: Date | null;
  error: boolean;
}

export function useTasasVivas(): TasasVivas {
  const [estado, setEstado] = useState<TasasVivas>({ tasas: {}, inicio: {}, hora: null, error: false });

  useEffect(() => {
    let vigente = true;
    async function consultar() {
      let tasas: Record<string, number> = {};
      try {
        const r = await fetch('https://api.coinbase.com/v2/exchange-rates?currency=USD', { cache: 'no-store' });
        const crudas: Record<string, string> = (await r.json())?.data?.rates ?? {};
        tasas = Object.fromEntries(Object.entries(crudas).map(([k, v]) => [k, Number(v)]));
      } catch { /* sin red: se marca abajo */ }
      if (!vigente) return;
      setEstado(a => (tasas.COP > 0
        ? { tasas, inicio: a.hora ? a.inicio : tasas, hora: new Date(), error: false }
        : { ...a, error: true }));
    }
    consultar();
    const id = window.setInterval(consultar, CADA_CAMBIO_MS);
    document.addEventListener('visibilitychange', consultar);
    window.addEventListener('online', consultar);
    window.addEventListener('focus', consultar);
    return () => {
      vigente = false;
      window.clearInterval(id);
      document.removeEventListener('visibilitychange', consultar);
      window.removeEventListener('online', consultar);
      window.removeEventListener('focus', consultar);
    };
  }, []);

  return estado;
}

/* ── Historial diario (fawazahmed0/exchange-api) ─────────── */
async function tasaDelDia(fecha: string, activo: string, moneda: string): Promise<number | null> {
  const a = activo.toLowerCase();
  try {
    const r = await fetch(`https://cdn.jsdelivr.net/npm/@fawazahmed0/currency-api@${fecha}/v1/currencies/${a}.json`);
    if (!r.ok) return null;
    const v = (await r.json())?.[a]?.[moneda.toLowerCase()];
    return typeof v === 'number' && v > 0 ? v : null;
  } catch {
    return null;
  }
}

/** Precios diarios hasta ayer. Guarda lo descargado para pedir después solo lo nuevo. */
export async function historialDiario(activo: string, moneda: string): Promise<number[]> {
  if (!CODIGO.test(activo) || !CODIGO.test(moneda)) return [];
  const llave = `sebasweb:tasas:${activo}/${moneda}`;
  let guardado: Record<string, number> = {};
  try { guardado = JSON.parse(localStorage.getItem(llave) ?? '{}'); } catch { /* caché dañada */ }

  const fechas = Array.from({ length: DIAS_HISTORIA }, (_, i) => {
    const d = new Date();
    d.setDate(d.getDate() - (DIAS_HISTORIA - i));
    return fechaLocal(d);
  });
  const faltan = fechas.filter(x => !(x in guardado));

  for (let i = 0; i < faltan.length; i += EN_PARALELO) {
    await Promise.all(faltan.slice(i, i + EN_PARALELO).map(async fecha => {
      const tasa = await tasaDelDia(fecha, activo, moneda);
      if (tasa !== null) guardado[fecha] = tasa;
    }));
  }

  const vigentes = fechas.filter(x => x in guardado);
  try {
    localStorage.setItem(llave, JSON.stringify(Object.fromEntries(vigentes.map(x => [x, guardado[x]]))));
  } catch { /* sin espacio: se volverá a descargar */ }
  return vigentes.map(x => guardado[x]);
}
