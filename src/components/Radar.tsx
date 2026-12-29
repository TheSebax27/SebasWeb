import { useEffect, useMemo, useState } from 'react';
import { historialDiario, usePreciosVivos, SIN_PRECIO } from '../lib/mercado';
import { analizar, probar, proyectar, puntaje, veredicto, MINIMO_DIAS, type Acierto } from '../lib/senales';
import { Badge, Field, Skeleton, selectCls } from './UI';
import { Grafico, Precios } from './Grafico';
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

const textoAcierto = (a: Acierto) =>
  a.senales === 0 ? 'no apareció' : `acertó ${a.aciertos} de ${a.senales} (${num((a.aciertos / a.senales) * 100, 0)}%)`;

export function Radar({ activos, monedas, posicionDe }: {
  activos: string[];
  monedas: string[];
  posicionDe: (activo: string, moneda: string) => MiPosicion | null;
}) {
  const [activo, setActivo] = useState('USD');
  const [moneda, setMoneda] = useState('COP');
  const [historia, setHistoria] = useState<{ par: string; serie: number[] } | null>(null);
  const [rango, setRango] = useState<Rango>('1d');
  const vivos = usePreciosVivos([`${activo}/${moneda}`]);
  const par = `${activo}/${moneda}`;
  const respaldo = vivos[par] ?? SIN_PRECIO;

  // Fuente principal: la misma del gráfico, para que todos los números coincidan.
  const grafico = useSerie(activo, moneda, rango);
  const hoy = useSerie(activo, moneda, '1d');
  const anio = useSerie(activo, moneda, '1y');
  const vivo = hoy.datos
    ? { precio: hoy.datos.precio, hora: new Date(hoy.datos.hora), error: hoy.error }
    : respaldo;

  // Sin gráfico (por ejemplo en desarrollo local) se usa el historial anterior.
  const sinAnio = anio.error && !anio.datos;
  useEffect(() => {
    if (!sinAnio) return;
    let vigente = true;
    historialDiario(activo, moneda).then(serie => { if (vigente) setHistoria({ par, serie }); });
    return () => { vigente = false; };
  }, [activo, moneda, par, sinAnio]);

  const pasado = useMemo(() => {
    if (anio.datos) return anio.datos.puntos.slice(0, -1).map(p => p[1]);
    return historia?.par === par ? historia.serie : null;
  }, [anio.datos, historia, par]);
  const serie = useMemo(
    () => (pasado && vivo.precio !== null ? [...pasado, vivo.precio] : pasado),
    [pasado, vivo.precio],
  );
  // El historial de mercado trae días hábiles (5 por semana); el de respaldo, todos.
  const habiles = anio.datos !== null;
  const prueba = useMemo(
    () => (pasado && pasado.length >= MINIMO_DIAS ? probar(pasado, habiles ? 5 : 7) : null),
    [pasado, habiles],
  );

  const listo = serie !== null && serie.length >= MINIMO_DIAS && activo !== moneda;
  const analisis = listo ? analizar(serie) : [];
  const voto = puntaje(analisis);
  const general = veredicto(voto);
  const rangos = listo
    ? proyectar(serie, habiles ? [5, 21, 63] : [7, 30, 90]).map((r, i) => ({ ...r, dias: [7, 30, 90][i] }))
    : [];
  const inclinacion = voto > 0 ? 'Las reglas se inclinan a que suba' : voto < 0 ? 'Las reglas se inclinan a que baje' : 'No hay una dirección clara';
  const posicion = posicionDe(activo, moneda);
  const propios = posicion && vivo.precio !== null ? mensajesPropios(vivo.precio, posicion, activo) : [];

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

      {activo !== moneda && (
        <>
          {vivo.precio !== null && <Precios key={par} par={par} medio={vivo.precio} />}
          <Grafico datos={grafico.datos} error={grafico.error} rango={rango} onRango={setRango} />
        </>
      )}

      {activo === moneda && <p className="text-xs text-gray-500">Elige dos monedas distintas.</p>}
      {activo !== moneda && serie === null && <Skeleton className="h-40" />}
      {activo !== moneda && serie !== null && !listo && <p className="text-xs text-gray-500">No hay suficiente historial para analizar {par}.</p>}

      {listo && (
        <>
          <div className="flex items-center gap-3 flex-wrap">
            <Badge variant={general.tono}>{general.texto}</Badge>
            {vivo.precio === null && <span className="text-xs text-amber-400">Calculado con el cierre de ayer.</span>}
          </div>

          <div className="rounded-lg border border-gray-800 bg-gray-950/40 p-3">
            <p className="text-sm font-semibold text-gray-100">¿Sube o baja en 7 días? {inclinacion}.</p>
            <p className="text-xs text-gray-400 mt-1">
              {rangos[0] && `Rango probable: entre ${num(rangos[0].bajo)} y ${num(rangos[0].alto)}. `}
              Nadie puede saberlo con seguridad; más abajo está cuántas veces han acertado estas reglas.
            </p>
          </div>

          {propios.length > 0 && (
            <ul className="flex flex-col gap-1">
              {propios.map(m => <li key={m} className="text-xs text-gray-300">{m}</li>)}
            </ul>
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

          <div>
            <h3 className="text-[10px] font-semibold tracking-[0.18em] uppercase text-gray-500 mb-2">Proyección por rangos ({moneda})</h3>
            <table className="w-full text-xs tabular-nums">
              <thead className="text-gray-600 text-left">
                <tr><th className="font-medium py-1">Plazo</th><th className="font-medium">Probable (2 de cada 3)</th><th className="font-medium">Amplio (19 de cada 20)</th></tr>
              </thead>
              <tbody className="text-gray-300">
                {rangos.map(r => (
                  <tr key={r.dias} className="border-t border-gray-800/60">
                    <td className="py-1.5">{r.dias} días</td>
                    <td>{num(r.bajo, 0)} – {num(r.alto, 0)}</td>
                    <td className="text-gray-500">{num(r.bajoAmplio, 0)} – {num(r.altoAmplio, 0)}</td>
                  </tr>
                ))}
              </tbody>
            </table>
            <p className="text-[11px] text-gray-600 mt-2">Calculado con la volatilidad de los últimos 90 días. Muestra cuánto puede moverse, no hacia dónde; las noticias pueden sacarlo del rango.</p>
          </div>

          {prueba && (
            <div className="border border-amber-900/60 bg-amber-950/20 rounded-lg p-3 text-xs text-gray-400 leading-relaxed">
              <p className="text-amber-400 font-semibold mb-1">¿Qué tanto aciertan estas señales en {par}?</p>
              <p>En {prueba.diasProbados} días pasados, mirando 7 días después: la señal de compra {textoAcierto(prueba.compra)} y la de venta {textoAcierto(prueba.venta)}.</p>
              <p>Como comparación, sin señales el precio subió el {num((prueba.subioBase / prueba.diasProbados) * 100, 0)}% de las veces. No incluye el spread ni comisiones. Son pocos casos y los días seguidos se repiten: no lo tomes como garantía.</p>
            </div>
          )}
        </>
      )}

      <p className="text-[11px] text-gray-600">
        {anio.datos ? 'Tasa media de mercado (Yahoo Finance), distinta al precio de ARQ.' : 'Tasa media de mercado (Coinbase en vivo, historial de exchange-api), distinta al precio de ARQ.'}
        Las señales son reglas automáticas, no asesoría financiera.
      </p>
    </section>
  );
}
