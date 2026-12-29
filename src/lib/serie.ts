/* Historial intradía y largo, a través de api/serie.js. */
import { useEffect, useState } from 'react';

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
