import { useEffect, useMemo, useState } from 'react';
import { historialDiario, usePreciosVivos, SIN_PRECIO } from '../lib/mercado';
import { analizar, puntaje, MINIMO_DIAS } from '../lib/senales';
import { historiaOficial, type Historia } from '../lib/oficial';
import { estudiar, type Lado } from '../lib/probabilidad';
import { SenalViva, mensajesEnVivo, type Mensaje } from './SenalViva';
import { Badge, Field, Skeleton, selectCls } from './UI';
import { Grafico, Precios, leerMargen } from './Grafico';
import { useSerie, type Rango } from '../lib/serie';

const num = (n: number, dec = 2) => n.toLocaleString('es', { maximumFractionDigits: dec });

export interface MiPosicion { cantidad: number; costo: number; objetivo: number | null; limite: number | null }

function mensajesPropios(precio: number, p: MiPosicion, activo: string): string[] {
  if (p.cantidad <= 0) return [];
  const promedio = p.costo / p.cantidad;
  const cambio = (precio / promedio - 1) * 100;
  const lista = [`Tienes ${num(p.cantidad, 8)} ${activo} a ${num(promedio)} en promedio: el mercado está ${num(Math.abs(cambio))}% ${cambio >= 0 ? 'por encima' : 'por debajo'}.`];
  if (p.objetivo !== null && precio >= p.objetivo) lista.push(`El mercado ya pasó tu objetivo (${num(p.objetivo)}). Revisa el precio en ARQ.`);
  if (p.limite !== null && precio <= p.limite) lista.push(`El mercado cayó a tu límite de pérdida (${num(p.limite)}). Revisa el precio en ARQ.`);
  return lista;
}

const pct = (n: number) => `${num(n * 100, 0)}%`;
const fecha = (f: string) => new Date(f + 'T12:00:00').toLocaleDateString('es-CO', { day: 'numeric', month: 'short', year: 'numeric' });

export function Radar({ activos, monedas, posicionDe, operacionesDe, vista }: {
  operacionesDe: (activo: string, moneda: string) => { fecha: string; tipo: 'compra' | 'venta'; precio: number }[];
  vista: 'ahora' | 'analisis';
  activos: string[];
  monedas: string[];
  posicionDe: (activo: string, moneda: string) => MiPosicion | null;
}) {
  const [activo, setActivo] = useState('USD');
  const [moneda, setMoneda] = useState('COP');
  const [historia, setHistoria] = useState<{ par: string; datos: Historia | null; serie: number[] } | null>(null);
  const [rango, setRango] = useState<Rango>('1d');
  const vivos = usePreciosVivos([`${activo}/${moneda}`]);
  const par = `${activo}/${moneda}`;
  const respaldo = vivos[par] ?? SIN_PRECIO;

  // Fuente principal: la misma del gráfico, para que todos los números coincidan.
  const grafico = useSerie(activo, moneda, rango);
  const hoy = useSerie(activo, moneda, '1d');
  const vivo = hoy.datos
    ? { precio: hoy.datos.precio, hora: new Date(hoy.datos.hora), error: hoy.error }
    : respaldo;

  // El análisis usa la historia oficial; si el par no la tiene, el historial de mercado.
  useEffect(() => {
    let vigente = true;
    historiaOficial(activo, moneda).then(async datos => {
      const serie = datos ? datos.valores : await historialDiario(activo, moneda);
      if (vigente) setHistoria({ par, datos, serie });
    });
    return () => { vigente = false; };
  }, [activo, moneda, par]);

  const actual = historia?.par === par ? historia : null;
  const serie = actual?.serie ?? null;
  const oficial = actual?.datos ?? null;
  const listo = serie !== null && serie.length >= MINIMO_DIAS && activo !== moneda;
  // Las reglas se recalculan con cada precio en vivo que llega.
  const analisis = useMemo(
    () => (listo ? analizar(vivo.precio === null ? serie.slice(-200) : [...serie.slice(-199), vivo.precio]) : []),
    [listo, serie, vivo.precio],
  );
  const puntos = puntaje(analisis);
  const estudio = useMemo(() => (oficial ? estudiar(oficial.valores) : null), [oficial]);
  const plazos = estudio?.grupos[Math.sign(puntos) as Lado];
  const semana = plazos?.[0];
  const margen = leerMargen(par);
  const costo = margen.compra - margen.venta;
  const posicion = posicionDe(activo, moneda);
  const precioAhora = vivo.precio ?? serie?.[serie.length - 1] ?? null;
  const mensajes: Mensaje[] = listo && precioAhora !== null
    ? [
      ...mensajesEnVivo(precioAhora, hoy.datos, serie, margen),
      ...(posicion ? mensajesPropios(precioAhora, posicion, activo).map(texto => ({ texto, tono: 'neutro' as const })) : []),
    ]
    : [];

  return (
    <section className="bg-gray-900/70 backdrop-blur-sm border border-gray-800 rounded-xl p-5 mb-8 flex flex-col gap-5">
      <div className="flex items-end justify-between gap-4 flex-wrap">
        <div className="flex gap-3">
          <Field label="Divisa">
            <select className={selectCls} value={activo} onChange={e => setActivo(e.target.value)}>
              {activos.map(a => <option key={a}>{a}</option>)}
            </select>
          </Field>
          <Field label="En">
            <select className={selectCls} value={moneda} onChange={e => setMoneda(e.target.value)}>
              {monedas.map(m => <option key={m}>{m}</option>)}
            </select>
          </Field>
        </div>
        <div className="text-right" aria-live="polite">
          <div className="font-serif text-3xl text-gray-50 tabular-nums">{vivo.precio === null ? '—' : num(vivo.precio)}</div>
          <div className={`text-[11px] ${vivo.error ? 'text-amber-400' : 'text-gray-500'}`}>
            {vivo.error ? 'Sin conexión con el precio en vivo' : vivo.hora
              ? `En vivo · ${vivo.hora.toLocaleTimeString('es', { hour: '2-digit', minute: '2-digit', second: '2-digit' })}`
              : 'Consultando...'}
          </div>
        </div>
      </div>

      {vista === 'ahora' && listo && (
        <SenalViva par={par} puntos={puntos} semana={semana ?? null} mensajes={mensajes} hora={vivo.hora} error={vivo.error} />
      )}

      {vista === 'ahora' && activo !== moneda && (
        <>
          {vivo.precio !== null && <Precios key={par} par={par} medio={vivo.precio} />}
          <Grafico datos={grafico.datos} error={grafico.error} rango={rango} onRango={setRango} marcas={operacionesDe(activo, moneda)}
            promedio={posicion && posicion.cantidad > 0 ? posicion.costo / posicion.cantidad : null} />
        </>
      )}

      {activo === moneda && <p className="text-xs text-gray-500">Elige dos monedas distintas.</p>}
      {activo !== moneda && serie === null && <Skeleton className="h-40" />}
      {activo !== moneda && serie !== null && !listo && <p className="text-xs text-gray-500">No hay suficiente historial para analizar {par}.</p>}

      {vista === 'analisis' && listo && (
        <>
          {semana ? (
            <div className="rounded-lg border border-gray-800 bg-gray-950/40 p-4 flex flex-col gap-2">
              <p className="text-[11px] text-gray-500">Respaldo histórico · ventaja {semana.ventaja === 'ninguna' ? 'no demostrada' : semana.ventaja}</p>
              <p className="text-sm text-gray-200 leading-relaxed">
                En {num(semana.casos, 0)} días parecidos a este, una semana después el precio había subido el <strong>{pct(semana.subio)}</strong> de las veces (un día cualquiera: {pct(semana.base)}).
              </p>
              <p className="text-xs text-gray-400 leading-relaxed">
                El cambio típico en esos casos fue {semana.mediana >= 0 ? '+' : '−'}{num(Math.abs(semana.mediana) * 100)}% y el margen entre comprar y vender es cerca de {num(costo * 100)}%.
                {Math.abs(semana.mediana) < costo && ' El margen se come ese movimiento: entrar y salir por esta señal probablemente pierde plata.'}
              </p>
            </div>
          ) : (
            <p className="text-xs text-amber-400">No hay historia oficial suficiente para calcular probabilidades de {par} (sin fuente o sin conexión). La señal usa solo los indicadores.</p>
          )}

          {plazos && (
            <div className="overflow-x-auto">
              <h3 className="text-[10px] font-semibold tracking-[0.18em] uppercase text-gray-500 mb-2">Qué pasó después, en 10 años ({moneda})</h3>
              <table className="w-full text-xs tabular-nums min-w-[460px]">
                <thead className="text-gray-600 text-left">
                  <tr><th className="font-medium py-1">Plazo</th><th className="font-medium">Subió</th><th className="font-medium">Normal</th><th className="font-medium">Probable (2 de 3)</th><th className="font-medium">Amplio (19 de 20)</th></tr>
                </thead>
                <tbody className="text-gray-300">
                  {plazos.map(r => (
                    <tr key={r.dias} className="border-t border-gray-800/60">
                      <td className="py-1.5">{r.dias} días</td>
                      <td className={r.ventaja === 'ninguna' ? 'text-gray-400' : r.subio > r.base ? 'text-sage-400' : 'text-rose-400'}>{pct(r.subio)}</td>
                      <td className="text-gray-500">{pct(r.base)}</td>
                      <td>{num(r.bajo, 0)} – {num(r.alto, 0)}</td>
                      <td className="text-gray-500">{num(r.bajoAmplio, 0)} – {num(r.altoAmplio, 0)}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
              <p className="text-[11px] text-gray-600 mt-2">"Subió" en color solo cuando se aparta de lo normal más de lo que explica el azar. Los rangos muestran cuánto puede moverse, ajustados a la agitación actual.</p>
            </div>
          )}

          <div className="grid sm:grid-cols-2 gap-3">
            {analisis.map(a => (
              <div key={a.nombre} className="bg-gray-950/40 border border-gray-800/70 rounded-lg p-3 flex flex-col gap-1.5">
                <div className="flex justify-between items-center gap-2">
                  <span className="text-[10px] font-semibold tracking-[0.16em] uppercase text-gray-500">{a.nombre}</span>
                  <Badge variant={a.voto > 0 ? 'success' : a.voto < 0 ? 'error' : 'neutral'}>
                    {a.voto > 0 ? 'Comprar' : a.voto < 0 ? 'Vender' : 'Neutral'}
                  </Badge>
                </div>
                <p className="text-xs text-gray-400 leading-relaxed">{a.mensaje}</p>
              </div>
            ))}
          </div>
        </>
      )}

      <p className="text-[11px] text-gray-600 leading-relaxed">
        {oficial
          ? `Análisis con ${oficial.fuente}: ${num(oficial.valores.length, 0)} datos del ${fecha(oficial.fechas[0])} al ${fecha(oficial.fechas[oficial.fechas.length - 1])}; último ${num(oficial.valores[oficial.valores.length - 1])}. `
          : 'Análisis con historial de mercado (exchange-api), no oficial. '}
        El gráfico y los precios en vivo son de mercado (Yahoo Finance) y difieren de ARQ. Reglas automáticas, no asesoría financiera: el pasado no garantiza el futuro.
      </p>
    </section>
  );
}
