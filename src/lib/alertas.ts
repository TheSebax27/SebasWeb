/* Alertas de precio. Se guardan en este navegador, separadas por usuario. */
import { useEffect, useState } from 'react';

export interface Alerta {
  id: string;
  activo: string;
  moneda: string;
  tipo: 'comprar' | 'vender'; // comprar: avisa si baja hasta ahí; vender: si sube
  precio: number;             // precio de ARQ (estimado)
  disparada?: number;         // hora en que se cumplió
  vista?: boolean;
}

const EVENTO = 'sebasweb:alertas';
const llave = (usuario: string) => `sebasweb:alertas:${usuario}`;

export function leerAlertas(usuario: string): Alerta[] {
  try {
    const lista = JSON.parse(localStorage.getItem(llave(usuario)) ?? '[]');
    return Array.isArray(lista) ? lista : [];
  } catch { return []; }
}

/** Devuelve false si el navegador no dejó guardar. */
export function guardarAlertas(usuario: string, lista: Alerta[]) {
  try { localStorage.setItem(llave(usuario), JSON.stringify(lista)); } catch { return false; }
  window.dispatchEvent(new Event(EVENTO));
  return true;
}

export function useAlertas(usuario: string) {
  const [lista, setLista] = useState(() => leerAlertas(usuario));
  useEffect(() => {
    const releer = () => setLista(leerAlertas(usuario));
    releer();
    window.addEventListener(EVENTO, releer);
    window.addEventListener('storage', releer);
    return () => {
      window.removeEventListener(EVENTO, releer);
      window.removeEventListener('storage', releer);
    };
  }, [usuario]);
  return lista;
}
