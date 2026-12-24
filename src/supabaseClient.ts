import { createClient } from '@supabase/supabase-js';

const supabaseUrl = import.meta.env.VITE_SUPABASE_URL as string;
const supabaseAnonKey = import.meta.env.VITE_SUPABASE_ANON_KEY as string;

if (!supabaseUrl || !supabaseAnonKey) {
  throw new Error('Faltan VITE_SUPABASE_URL / VITE_SUPABASE_ANON_KEY en el .env');
}

/* ── "Recordarme" ──────────────────────────────────────────────────
   Por defecto el cliente de Supabase siempre guarda la sesión en
   localStorage (persiste aunque se cierre el navegador). Para que el
   checkbox "Recordarme" del login tenga un efecto real, decidimos en
   qué storage se guarda la sesión: localStorage si el usuario eligió
   recordar, sessionStorage (se borra al cerrar la pestaña) si no. */
const REMEMBER_FLAG = 'sebasweb-remember';

export function setRecordarSesion(recordar: boolean) {
  try { localStorage.setItem(REMEMBER_FLAG, recordar ? '1' : '0'); } catch { /* storage no disponible */ }
}

function activeStorage(): Storage {
  const recordar = localStorage.getItem(REMEMBER_FLAG) !== '0';
  return recordar ? localStorage : sessionStorage;
}

const authStorage = {
  getItem: (key: string) => activeStorage().getItem(key) ?? sessionStorage.getItem(key) ?? localStorage.getItem(key),
  setItem: (key: string, value: string) => activeStorage().setItem(key, value),
  removeItem: (key: string) => { localStorage.removeItem(key); sessionStorage.removeItem(key); },
};

export const supabase = createClient(supabaseUrl, supabaseAnonKey, {
  auth: { storage: authStorage },
});
