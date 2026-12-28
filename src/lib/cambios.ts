import { useEffect, useRef } from 'react';

export type TablaCambiada = 'transacciones' | 'notas' | 'metas';

const EVENTO = 'sebasweb:cambio';

export function avisarCambio(tabla: TablaCambiada) {
  window.dispatchEvent(new CustomEvent<TablaCambiada>(EVENTO, { detail: tabla }));
}

export function useAlCambiar(tabla: TablaCambiada, recargar: () => void) {
  // La ref evita recargar con filtros viejos (ej. el mes elegido en Finanzas).
  const ref = useRef(recargar);
  ref.current = recargar;

  useEffect(() => {
    const manejar = (e: Event) => {
      if ((e as CustomEvent<TablaCambiada>).detail === tabla) ref.current();
    };
    window.addEventListener(EVENTO, manejar);
    return () => window.removeEventListener(EVENTO, manejar);
  }, [tabla]);
}
