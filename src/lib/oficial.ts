/* Historia diaria de 10 años desde fuentes oficiales:
   - COP: TRM certificada por la Superintendencia Financiera (datos.gov.co).
   - Otras monedas: tasas de referencia del Banco Central Europeo (frankfurter.dev). */

export interface Historia { fechas: string[]; valores: number[]; fuente: string }

const EQUIVALE: Record<string, string> = { USDC: 'USD', EURC: 'EUR' };
const BCE = ['USD', 'EUR', 'GBP', 'MXN', 'BRL'];
const ANIOS = 10;

function desde() {
  const d = new Date();
  d.setFullYear(d.getFullYear() - ANIOS);
  return d.toISOString().slice(0, 10);
}

async function json(url: string) {
  const r = await fetch(url);
  if (!r.ok) throw new Error(`HTTP ${r.status}`);
  return r.json();
}

async function trm(): Promise<[string, number][]> {
  const filas: { valor: string; vigenciadesde: string }[] = await json(
    `https://www.datos.gov.co/resource/32sa-8pi3.json?$select=valor,vigenciadesde&$where=vigenciadesde>'${desde()}'&$order=vigenciadesde&$limit=5000`,
  );
  return filas.map(f => [f.vigenciadesde.slice(0, 10), Number(f.valor)] as [string, number]).filter(f => f[1] > 0);
}

async function bce(activo: string, moneda: string): Promise<[string, number][]> {
  const d = await json(`https://api.frankfurter.dev/v1/${desde()}..?base=${activo}&symbols=${moneda}`);
  return Object.entries(d.rates as Record<string, Record<string, number>>)
    .map(([fecha, t]) => [fecha, t[moneda]] as [string, number])
    .filter(f => f[1] > 0)
    .sort((a, b) => a[0].localeCompare(b[0]));
}

const guardadas = new Map<string, Promise<Historia | null>>();

async function descargar(a: string, b: string): Promise<Historia | null> {
  let filas: [string, number][];
  let fuente: string;
  if (b === 'COP' && a === 'USD') {
    filas = await trm();
    fuente = 'TRM certificada por la Superintendencia Financiera (datos.gov.co)';
  } else if (b === 'COP' && BCE.includes(a)) {
    const [dolar, cruce] = await Promise.all([trm(), bce(a, 'USD')]);
    // A cada TRM le corresponde la última tasa europea publicada hasta esa fecha.
    let j = 0;
    filas = [];
    for (const [fecha, valor] of dolar) {
      while (j + 1 < cruce.length && cruce[j + 1][0] <= fecha) j++;
      if (cruce[j] && cruce[j][0] <= fecha) filas.push([fecha, valor * cruce[j][1]]);
    }
    fuente = 'TRM oficial (datos.gov.co) cruzada con el Banco Central Europeo';
  } else if (BCE.includes(a) && BCE.includes(b)) {
    filas = await bce(a, b);
    fuente = 'tasas de referencia del Banco Central Europeo';
  } else {
    return null;
  }
  return filas.length ? { fechas: filas.map(f => f[0]), valores: filas.map(f => f[1]), fuente } : null;
}

/** Devuelve null si el par no tiene fuente oficial o no hubo respuesta. */
export function historiaOficial(activo: string, moneda: string): Promise<Historia | null> {
  const a = EQUIVALE[activo] ?? activo;
  if (a === moneda) return Promise.resolve(null);
  const clave = `${a}/${moneda}/${new Date().toDateString()}`;
  let pedido = guardadas.get(clave);
  if (!pedido) {
    pedido = descargar(a, moneda).catch(() => { guardadas.delete(clave); return null; });
    guardadas.set(clave, pedido);
  }
  return pedido;
}
