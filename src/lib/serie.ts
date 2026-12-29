/* Historial intradía y largo, a través de api/serie.js. */
import { useEffect, useState } from 'react';
import { usePreciosVivos, type Vivo } from './mercado';

export type Rango = '1d' | '5d' | '1mo' | '6mo' | '1y' | '5y';

export interface Serie {
  puntos: [number, number][]; // [hora en ms, precio]
  precio: number;
  hora: number;
  cierreAnterior: number | null;
}

// Las monedas estables siguen a su moneda de referencia.
const EQUIVALE: Record<string, string> = { USDC: 'USD', EURC: 'EUR' };

/** `datos` es null mientras carga; `error` indica que la fuente no respondió. */
export function useSerie(activo: string, moneda: string, rango: Rango) {
  const a = EQUIVALE[activo] ?? activo;
  const clave = `${a}/${moneda}/${rango}`;
  const [estado, setEstado] = useState<{ clave: string; datos: Serie | null; error: boolean }>({ clave: '', datos: null, error: false });

  useEffect(() => {
    let vigente = true;
    async function consultar() {
      let datos: Serie | null = null;
      try {
        const r = await fetch(`/api/serie?activo=${a}&moneda=${moneda}&rango=${rango}`);
        const j = await r.json();
        if (r.ok && Array.isArray(j.puntos)) datos = j;
      } catch { /* sin red o sin función (desarrollo local) */ }
      if (!vigente) return;
      // Si falla, conserva lo último y lo marca.
      setEstado(previo => ({ clave, datos: datos ?? (previo.clave === clave ? previo.datos : null), error: !datos }));
    }
    consultar();
    const id = window.setInterval(consultar, rango === '1d' ? 10_000 : 60_000);
    window.addEventListener('focus', consultar);
    return () => {
      vigente = false;
      window.clearInterval(id);
      window.removeEventListener('focus', consultar);
    };
  }, [a, moneda, rango, clave]);

  return estado.clave === clave ? estado : { clave, datos: null, error: false };
}

/** Precio de mercado actual de un par, o null si la fuente no responde. */
export async function precioMercado(activo: string, moneda: string): Promise<number | null> {
  try {
    const r = await fetch(`/api/serie?activo=${EQUIVALE[activo] ?? activo}&moneda=${moneda}&rango=1d`);
    const j = await r.json();
    return r.ok && j.precio > 0 ? j.precio : null;
  } catch { return null; }
}

/** Como usePreciosVivos, pero prefiere la misma fuente del gráfico y deja Coinbase de respaldo. */
export function useMercado(pares: string[]): Record<string, Vivo> {
  const respaldo = usePreciosVivos(pares);
  const [mercado, setMercado] = useState<Record<string, Vivo>>({});
  const clave = [...new Set(pares)].sort().join(',');

  useEffect(() => {
    let vigente = true;
    async function consultar() {
      for (const par of clave.split(',').filter(Boolean)) {
        const [activo, moneda] = par.split('/');
        const precio = await precioMercado(activo, moneda);
        if (!vigente) return;
        setMercado(previo => {
          const nuevo = { ...previo };
          if (precio !== null) nuevo[par] = { precio, hora: new Date(), error: false };
          else delete nuevo[par];
          return nuevo;
        });
      }
    }
    consultar();
    const id = window.setInterval(consultar, 15_000);
    return () => { vigente = false; window.clearInterval(id); };
  }, [clave]);

  return { ...respaldo, ...mercado };
}
