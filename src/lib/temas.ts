/* Temas "de traje". Los colores de cada uno están en index.css; aquí solo se elige. */
export const TEMAS = [
  { id: 'sebas',     nombre: 'Sebas',      colores: ['#0E0E12', '#E11D42'] },
  { id: 'clasico',   nombre: 'Clásico',    colores: ['#1D3A8A', '#E11D2E'] },
  { id: 'simbionte', nombre: 'Simbionte',  colores: ['#000000', '#E5E7EB'] },
  { id: 'miles',     nombre: 'Miles',      colores: ['#160A22', '#FF1E3C'] },
  { id: '2099',      nombre: '2099',       colores: ['#04141C', '#1D6FF2'] },
] as const;

export type Tema = (typeof TEMAS)[number]['id'];
const LLAVE = 'sebasweb:tema';

export function temaGuardado(): Tema {
  try {
    const t = localStorage.getItem(LLAVE);
    return TEMAS.find(x => x.id === t)?.id ?? 'sebas';
  } catch { return 'sebas'; }
}

export function aplicarTema(tema: Tema) {
  document.documentElement.dataset.tema = tema;
  try { localStorage.setItem(LLAVE, tema); } catch { /* sin guardado: dura hasta recargar */ }
}
