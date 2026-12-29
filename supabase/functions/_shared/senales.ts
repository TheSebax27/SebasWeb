/* Cálculos puros sobre una serie diaria de precios (del más antiguo al más reciente).
   Son reglas técnicas mecánicas: describen lo que pasó, no garantizan lo que viene. */

export type Voto = 1 | 0 | -1; // 1 favorece comprar, -1 favorece vender

export interface Analisis { nombre: string; voto: Voto; mensaje: string }

export const MINIMO_DIAS = 30;

const media = (v: number[]) => v.reduce((s, x) => s + x, 0) / v.length;
const desviacion = (v: number[]) => {
  const m = media(v);
  return Math.sqrt(media(v.map(x => (x - m) ** 2)));
};
const f = (n: number) => n.toLocaleString('es', { maximumFractionDigits: 2 });

/** RSI de 14 días (promedio simple de subidas y bajadas). */
export function rsi(serie: number[], dias = 14): number {
  const tramo = serie.slice(-(dias + 1));
  let sube = 0, baja = 0;
  for (let i = 1; i < tramo.length; i++) {
    const d = tramo[i] - tramo[i - 1];
    if (d > 0) sube += d; else baja -= d;
  }
  if (sube + baja === 0) return 50;
  return (sube / (sube + baja)) * 100;
}

export function analizar(serie: number[]): Analisis[] {
  if (serie.length < MINIMO_DIAS) return [];
  const actual = serie[serie.length - 1];
  const mes = serie.slice(-30);
  const trimestre = serie.slice(-90);

  const prom = media(mes);
  const desv = desviacion(mes);
  const z = desv > 0 ? (actual - prom) / desv : 0;

  const min = Math.min(...trimestre);
  const max = Math.max(...trimestre);
  const pos = max > min ? ((actual - min) / (max - min)) * 100 : 50;

  const fuerza = rsi(serie);

  const corta = media(serie.slice(-7));
  const cruce = (corta / prom - 1) * 100;

  return [
    {
      nombre: 'Precio frente al mes',
      voto: z <= -1 ? 1 : z >= 1 ? -1 : 0,
      mensaje: z <= -1 ? `Barato frente a su promedio de 30 días (${f(prom)}).`
        : z >= 1 ? `Caro frente a su promedio de 30 días (${f(prom)}).`
        : `Cerca de su promedio de 30 días (${f(prom)}).`,
    },
    {
      nombre: 'Rango de 90 días',
      voto: pos <= 20 ? 1 : pos >= 80 ? -1 : 0,
      mensaje: `Está al ${f(Math.round(pos))}% entre el mínimo (${f(min)}) y el máximo (${f(max)}).`,
    },
    {
      nombre: 'RSI 14 días',
      voto: fuerza <= 30 ? 1 : fuerza >= 70 ? -1 : 0,
      mensaje: fuerza <= 30 ? `${f(Math.round(fuerza))}: ha caído mucho y rápido; a veces rebota.`
        : fuerza >= 70 ? `${f(Math.round(fuerza))}: ha subido mucho y rápido; a veces corrige.`
        : `${f(Math.round(fuerza))}: sin excesos.`,
    },
    {
      nombre: 'Tendencia',
      voto: cruce > 0.3 ? 1 : cruce < -0.3 ? -1 : 0,
      mensaje: cruce > 0.3 ? 'Viene subiendo: la semana está por encima del mes.'
        : cruce < -0.3 ? 'Viene bajando: la semana está por debajo del mes.'
        : 'Sin dirección clara.',
    },
  ];
}

export const puntaje = (lista: Analisis[]) => lista.reduce((s, a) => s + a.voto, 0);

export interface Veredicto { texto: string; tono: 'success' | 'error' | 'neutral' }

export function veredicto(p: number): Veredicto {
  if (p >= 2) return { texto: 'Señal de compra', tono: 'success' };
  if (p <= -2) return { texto: 'Señal de venta', tono: 'error' };
  if (p === 1) return { texto: 'Leve a favor de comprar', tono: 'neutral' };
  if (p === -1) return { texto: 'Leve a favor de vender', tono: 'neutral' };
  return { texto: 'Sin señal clara: esperar', tono: 'neutral' };
}

/** Cuánto suele moverse el precio en un día (desviación de los rendimientos, 90 días). */
export function volatilidadDiaria(serie: number[]) {
  const tramo = serie.slice(-91);
  if (tramo.length < 3) return 0;
  return desviacion(tramo.slice(1).map((x, i) => Math.log(x / tramo[i])));
}

export interface Rango { dias: number; bajo: number; alto: number; bajoAmplio: number; altoAmplio: number }

/** Rangos probables suponiendo que la volatilidad reciente se mantiene. No predice dirección. */
export function proyectar(serie: number[], horizontes = [7, 30, 90]): Rango[] {
  const actual = serie[serie.length - 1];
  const sigma = volatilidadDiaria(serie);
  return horizontes.map(dias => {
    const s = sigma * Math.sqrt(dias);
    return {
      dias,
      bajo: actual * Math.exp(-s), alto: actual * Math.exp(s),
      bajoAmplio: actual * Math.exp(-1.96 * s), altoAmplio: actual * Math.exp(1.96 * s),
    };
  });
}

export interface Acierto { senales: number; aciertos: number }
export interface Prueba { compra: Acierto; venta: Acierto; diasProbados: number; subioBase: number }

/** Repite las señales día a día usando solo el pasado y mira qué pasó `plazo` días después. */
export function probar(serie: number[], plazo = 7): Prueba {
  const r: Prueba = { compra: { senales: 0, aciertos: 0 }, venta: { senales: 0, aciertos: 0 }, diasProbados: 0, subioBase: 0 };
  for (let i = MINIMO_DIAS - 1; i + plazo < serie.length; i++) {
    const p = puntaje(analizar(serie.slice(0, i + 1)));
    const subio = serie[i + plazo] > serie[i];
    r.diasProbados++;
    if (subio) r.subioBase++;
    if (p >= 2) { r.compra.senales++; if (subio) r.compra.aciertos++; }
    if (p <= -2) { r.venta.senales++; if (serie[i + plazo] < serie[i]) r.venta.aciertos++; }
  }
  return r;
}
