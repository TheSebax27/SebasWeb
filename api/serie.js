/* Función de Vercel: trae el historial de un par desde Yahoo Finance (el navegador
   no puede pedirlo directo por CORS). Es una fuente no oficial y sin clave. */
const RANGOS = { '1d': '5m', '5d': '15m', '1mo': '1h', '6mo': '1d', '1y': '1d', '5y': '1wk' };
const MONEDAS = ['USD', 'EUR', 'GBP', 'COP', 'MXN', 'ARS', 'BRL'];

export default async function handler(req, res) {
  const { activo, moneda, rango } = req.query;
  if (!MONEDAS.includes(activo) || !MONEDAS.includes(moneda) || activo === moneda || !Object.hasOwn(RANGOS, rango)) {
    return res.status(400).json({ error: 'Parámetros no válidos' });
  }
  try {
    const r = await fetch(
      `https://query1.finance.yahoo.com/v8/finance/chart/${activo}${moneda}=X?range=${rango}&interval=${RANGOS[rango]}`,
      { headers: { 'User-Agent': 'Mozilla/5.0' } },
    );
    const dato = (await r.json())?.chart?.result?.[0];
    const cierres = dato?.indicators?.quote?.[0]?.close ?? [];
    const puntos = (dato?.timestamp ?? [])
      .map((t, i) => [t * 1000, cierres[i]])
      .filter(p => typeof p[1] === 'number' && p[1] > 0);
    if (puntos.length < 2) return res.status(502).json({ error: 'Sin datos' });
    res.setHeader('Cache-Control', 's-maxage=10, stale-while-revalidate=20');
    return res.status(200).json({
      puntos,
      precio: dato.meta.regularMarketPrice,
      hora: dato.meta.regularMarketTime * 1000,
      cierreAnterior: dato.meta.chartPreviousClose ?? null,
    });
  } catch {
    return res.status(502).json({ error: 'No se pudo consultar la fuente' });
  }
}
