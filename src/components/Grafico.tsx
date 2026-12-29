import { useState, type FormEvent, type PointerEvent } from 'react';
import type { Rango, Serie } from '../lib/serie';
import { inputCls } from './UI';
import { fechaLocal } from '../lib/utils';

const RANGOS: [Rango, string][] = [['1d', '1D'], ['5d', '1S'], ['1mo', '1M'], ['6mo', '6M'], ['1y', '1A'], ['5y', '5A']];

const num = (n: number) => n.toLocaleString('es-CO', { maximumFractionDigits: n >= 100 ? 2 : 4, minimumFractionDigits: n >= 100 ? 2 : 0 });

/* ── Comprar / Vender ────────────────────────────────────── */
// Factor sobre la tasa media. Se calibra con los precios que muestra ARQ.
const POR_DEFECTO = { compra: 1.0045, venta: 0.9955 };

export function leerMargen(par: string): typeof POR_DEFECTO {
  try { return JSON.parse(localStorage.getItem(`sebasweb:margen:${par}`) ?? 'null') ?? POR_DEFECTO; } catch { return POR_DEFECTO; }
}

export function Precios({ par, medio }: { par: string; medio: number }) {
  const [, setVersion] = useState(0);
  const [abierto, setAbierto] = useState(false);
  const [compra, setCompra] = useState('');
  const [venta, setVenta] = useState('');
  const margen = leerMargen(par);

  function calibrar(e: FormEvent) {
    e.preventDefault();
    const c = Number(compra), v = Number(venta);
    // Rechaza cifras lejanas al mercado: casi siempre son un error al escribir.
    if (!(c >= v && v > medio * 0.9 && c < medio * 1.1)) return;
    try { localStorage.setItem(`sebasweb:margen:${par}`, JSON.stringify({ compra: c / medio, venta: v / medio })); } catch { /* sin almacenamiento */ }
    setAbierto(false); setVersion(x => x + 1);
  }

  return (
    <div>
      <div className="flex gap-8">
        {([['Comprar', margen.compra], ['Vender', margen.venta]] as const).map(([titulo, factor]) => (
          <div key={titulo}>
            <div className="text-xs text-gray-500">{titulo}</div>
            <div className="text-2xl font-bold text-gray-50 tabular-nums">${num(medio * factor)}</div>
          </div>
        ))}
      </div>
      <button type="button" onClick={() => setAbierto(a => !a)} className="mt-1 text-[11px] text-gray-500 underline hover:text-gray-300 cursor-pointer">
        Estimado. Ajustar con los precios de ARQ
      </button>
      {abierto && (
        <form onSubmit={calibrar} className="mt-2 flex gap-2 items-center flex-wrap">
          <input className={inputCls} style={{ width: 130 }} type="number" step="any" placeholder="Comprar en ARQ" aria-label="Precio de comprar en ARQ" value={compra} onChange={e => setCompra(e.target.value)} />
          <input className={inputCls} style={{ width: 130 }} type="number" step="any" placeholder="Vender en ARQ" aria-label="Precio de vender en ARQ" value={venta} onChange={e => setVenta(e.target.value)} />
          <button type="submit" className="text-xs px-3 py-2 rounded-lg bg-gray-800 text-gray-100 hover:bg-gray-700 cursor-pointer">Guardar</button>
        </form>
      )}
    </div>
  );
}

/* ── Gráfico de línea ────────────────────────────────────── */
export function Grafico({ datos, error, rango, onRango, marcas = [], promedio = null }: {
  marcas?: { fecha: string; tipo: 'compra' | 'venta'; precio: number }[];
  promedio?: number | null;
  datos: Serie | null;
  error: boolean;
  rango: Rango;
  onRango: (r: Rango) => void;
}) {
  const [marcado, setMarcado] = useState<number | null>(null);

  const botones = (
    <div className="flex justify-between gap-1">
      {RANGOS.map(([valor, texto]) => (
        <button key={valor} type="button" aria-pressed={rango === valor} onClick={() => { onRango(valor); setMarcado(null); }}
          className={`w-10 h-10 rounded-full text-xs font-medium cursor-pointer ${rango === valor ? 'bg-gray-800 text-gray-50' : 'text-gray-500 hover:text-gray-200'}`}>
          {texto}
        </button>
      ))}
    </div>
  );

  if (!datos) {
    return (
      <div className="flex flex-col gap-3">
        <div className="h-52 flex items-center justify-center text-xs text-gray-500">
          {error ? 'El gráfico no está disponible (solo funciona en la web publicada en Vercel).' : 'Cargando gráfico...'}
        </div>
        {botones}
      </div>
    );
  }

  const { puntos } = datos;
  const valores = puntos.map(p => p[1]);
  // En 1D se compara con el cierre de ayer; en los demás, con el inicio del periodo.
  const base = rango === '1d' && datos.cierreAnterior ? datos.cierreAnterior : valores[0];
  let min = Math.min(...valores, base), max = Math.max(...valores, base);
  // La línea del promedio solo se dibuja si está cerca; si no, aplastaría el gráfico.
  const linea = promedio !== null && promedio >= min * 0.97 && promedio <= max * 1.03 ? promedio : null;
  if (linea !== null) { min = Math.min(min, linea); max = Math.max(max, linea); }
  const dias = puntos.map(p => fechaLocal(new Date(p[0])));
  const puestas = marcas
    .filter(m => m.fecha >= dias[0])
    .map(m => ({ ...m, k: Math.max(0, dias.findIndex(d => d >= m.fecha)) }));
  const x = (i: number) => (i / (puntos.length - 1)) * 100;
  const y = (v: number) => 92 - ((v - min) / (max - min || 1)) * 84;

  const i = marcado !== null && marcado < puntos.length ? marcado : puntos.length - 1;
  const actual = marcado !== null ? valores[i] : datos.precio;
  const cambio = actual - base;
  const sube = cambio >= 0;
  const color = sube ? '#34D399' : '#FF5470';
  const periodo = { '1d': 'Hoy', '5d': 'Esta semana', '1mo': 'Este mes', '6mo': '6 meses', '1y': '1 año', '5y': '5 años' }[rango];
  const cuando = new Date(puntos[i][0]).toLocaleString('es-CO', rango === '1d' || rango === '5d' || rango === '1mo'
    ? { day: 'numeric', month: 'short', hour: '2-digit', minute: '2-digit' }
    : { day: 'numeric', month: 'short', year: 'numeric' });

  function mover(e: PointerEvent<HTMLDivElement>) {
    const caja = e.currentTarget.getBoundingClientRect();
    const f = Math.min(1, Math.max(0, (e.clientX - caja.left) / caja.width));
    setMarcado(Math.round(f * (puntos.length - 1)));
  }

  return (
    <div className="flex flex-col gap-3">
      <p className="text-sm tabular-nums">
        <span className="text-gray-100">{sube ? '+' : '−'} ${num(Math.abs(cambio))}</span>{' '}
        <span style={{ color }}>{sube ? '▲' : '▼'} {Math.abs((cambio / base) * 100).toFixed(2)}%</span>
        <span className="text-gray-500"> · {marcado !== null ? `${cuando} · $${num(actual)}` : periodo}</span>
      </p>

      <div className="relative h-52 touch-pan-y" onPointerMove={mover} onPointerDown={mover} onPointerLeave={() => setMarcado(null)}
        role="img" aria-label={`Gráfico de precio: mínimo ${num(Math.min(...valores))}, máximo ${num(Math.max(...valores))}`}>
        <svg viewBox="0 0 100 100" preserveAspectRatio="none" className="absolute inset-0 w-full h-full">
          <line x1="0" x2="100" y1={y(base)} y2={y(base)} stroke="#5E5E69" strokeDasharray="4 4" vectorEffect="non-scaling-stroke" />
          {linea !== null && <line x1="0" x2="100" y1={y(linea)} y2={y(linea)} stroke="#FBBF24" strokeDasharray="6 3" vectorEffect="non-scaling-stroke" />}
          <polyline points={valores.map((v, k) => `${x(k)},${y(v)}`).join(' ')} fill="none" stroke={color} strokeWidth="2"
            strokeLinejoin="round" vectorEffect="non-scaling-stroke" />
          {marcado !== null && <line x1={x(i)} x2={x(i)} y1="0" y2="100" stroke="#5E5E69" vectorEffect="non-scaling-stroke" />}
        </svg>
        {puestas.map((m, n) => (
          <span key={n} title={`${m.tipo === 'compra' ? 'Compraste' : 'Vendiste'} a ${num(m.precio)} el ${m.fecha}`}
            className={`absolute w-4 h-4 -ml-2 -mt-2 rounded-full border border-gray-950 text-[9px] font-bold flex items-center justify-center text-gray-950 ${m.tipo === 'compra' ? 'bg-sage-400' : 'bg-amber-400'}`}
            style={{ left: `${x(m.k)}%`, top: `${y(valores[m.k])}%` }}>
            {m.tipo === 'compra' ? 'C' : 'V'}
          </span>
        ))}
        <span className="absolute w-2.5 h-2.5 -ml-[5px] -mt-[5px] rounded-full ring-4 ring-white/10" style={{ left: `${x(i)}%`, top: `${y(valores[i])}%`, background: color }} />
        <span className="absolute right-0 top-0 text-[10px] px-2 py-0.5 rounded-full bg-gray-800/90 text-gray-300 tabular-nums">{num(Math.max(...valores))}</span>
        <span className="absolute right-0 bottom-0 text-[10px] px-2 py-0.5 rounded-full bg-gray-800/90 text-gray-300 tabular-nums">{num(Math.min(...valores))}</span>
      </div>

      {promedio !== null && (
        <p className="text-[11px] text-amber-400 tabular-nums">
          Tu precio promedio: {num(promedio)} · el mercado está {Math.abs((datos.precio / promedio - 1) * 100).toFixed(2)}% {datos.precio >= promedio ? 'por encima' : 'por debajo'}
        </p>
      )}

      {botones}
      {error && <p className="text-[11px] text-amber-400">Sin respuesta de la fuente; se muestra el último dato.</p>}
    </div>
  );
}
