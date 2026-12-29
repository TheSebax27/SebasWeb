/* Qué pasó en el pasado en días parecidos a hoy. Nunca usa datos posteriores al
   día que evalúa para decidir a qué grupo pertenece. */
import { analizar, puntaje } from './senales';

export type Ventaja = 'clara' | 'débil' | 'ninguna';

export interface Plazo {
  dias: number;
  casos: number;      // días parecidos
  subio: number;      // fracción de esos casos en que el precio subió
  base: number;       // fracción en todos los días
  mediana: number;    // cambio típico en los días parecidos
  bajo: number; alto: number; bajoAmplio: number; altoAmplio: number;
  ventaja: Ventaja;
}

/** Resultados separados según si las reglas apuntaban a vender (-1), nada (0) o comprar (1). */
export type Lado = -1 | 0 | 1;
export interface Estudio { grupos: Record<Lado, Plazo[]> }

export const MINIMO_ESTUDIO = 500;
const VENTANA = 200;   // días que ve cada señal
const VOLATIL = 60;    // días para medir cuánto se está moviendo
const HORIZONTES = [{ dias: 7, habiles: 5 }, { dias: 30, habiles: 21 }, { dias: 90, habiles: 63 }];

function volatilidad(serie: number[], i: number) {
  const r: number[] = [];
  for (let k = i - VOLATIL + 1; k <= i; k++) r.push(Math.log(serie[k] / serie[k - 1]));
  const media = r.reduce((s, x) => s + x, 0) / r.length;
  return Math.sqrt(r.reduce((s, x) => s + (x - media) ** 2, 0) / (r.length - 1));
}

function cuantil(ordenados: number[], q: number) {
  const p = (ordenados.length - 1) * q;
  const i = Math.floor(p);
  return ordenados[i] + ((ordenados[i + 1] ?? ordenados[i]) - ordenados[i]) * (p - i);
}

export function estudiar(serie: number[]): Estudio | null {
  if (serie.length < MINIMO_ESTUDIO) return null;
  const n = serie.length;
  const puntajeEn = (i: number) => puntaje(analizar(serie.slice(Math.max(0, i - VENTANA + 1), i + 1)));

  const dias: { i: number; grupo: number; sigma: number }[] = [];
  for (let i = VENTANA - 1; i < n - 1; i++) dias.push({ i, grupo: Math.sign(puntajeEn(i)), sigma: volatilidad(serie, i) });

    const sigmaHoy = volatilidad(serie, n - 1);
  const precio = serie[n - 1];

  const resumir = (lado: Lado) => HORIZONTES.map(({ dias: calendario, habiles }) => {
    let casos = 0, subidas = 0, total = 0, subidasTotal = 0;
    const cambios: number[] = [];
    const normalizados: number[] = [];
    for (const d of dias) {
      if (d.i + habiles >= n) break;
      const cambio = serie[d.i + habiles] / serie[d.i] - 1;
      total++;
      if (cambio > 0) subidasTotal++;
      if (d.sigma > 0) normalizados.push(Math.log(1 + cambio) / (d.sigma * Math.sqrt(habiles)));
      if (d.grupo !== lado) continue;
      casos++;
      cambios.push(cambio);
      if (cambio > 0) subidas++;
    }
    cambios.sort((a, b) => a - b);
    normalizados.sort((a, b) => a - b);

    const subio = casos ? subidas / casos : 0;
    const base = subidasTotal / total;
    // Los plazos se solapan: la muestra independiente es mucho menor que el número de días.
    const error = Math.sqrt((base * (1 - base)) / Math.max(1, casos / habiles));
    const diferencia = Math.abs(subio - base);
    const ventaja: Ventaja = casos < 30 ? 'ninguna' : diferencia > 2 * error ? 'clara' : diferencia > error ? 'débil' : 'ninguna';
    const rango = (q: number) => precio * Math.exp(cuantil(normalizados, q) * sigmaHoy * Math.sqrt(habiles));

    return {
      dias: calendario, casos, subio, base, ventaja,
      mediana: casos ? cuantil(cambios, 0.5) : 0,
      bajo: rango(0.16), alto: rango(0.84), bajoAmplio: rango(0.025), altoAmplio: rango(0.975),
    };
  });

  return { grupos: { [-1]: resumir(-1), 0: resumir(0), 1: resumir(1) } };
}

export interface Conclusion { texto: string; tono: 'success' | 'error' | 'neutral' }

/** Solo recomienda un lado si el pasado muestra una ventaja en esa dirección. */
export function concluir(p: Plazo): Conclusion {
  if (p.ventaja !== 'ninguna' && p.subio > p.base && p.subio > 0.5) return { texto: 'Momento algo favorable para comprar', tono: 'success' };
  if (p.ventaja !== 'ninguna' && p.subio < p.base && p.subio < 0.5) return { texto: 'Momento algo favorable para vender', tono: 'error' };
  return { texto: 'Mejor esperar: hoy no hay ventaja', tono: 'neutral' };
}
