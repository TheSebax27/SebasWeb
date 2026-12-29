import { useEffect, useState } from 'react';
import { ArrowDownRight, ArrowLeftRight, ArrowUpRight } from 'lucide-react';
import { useTasasVivas } from '../lib/mercado';
import { inputCls, selectCls } from './UI';

const DIVISAS: Record<string, string> = {
  COP: 'Peso colombiano', USD: 'Dólar', EUR: 'Euro', GBP: 'Libra esterlina',
  MXN: 'Peso mexicano', BRL: 'Real brasileño', ARS: 'Peso argentino', CLP: 'Peso chileno',
  PEN: 'Sol peruano', CAD: 'Dólar canadiense', CHF: 'Franco suizo', JPY: 'Yen',
  USDC: 'USD Coin', EURC: 'Euro Coin',
};
const CODIGOS = Object.keys(DIVISAS);

function formato(n: number) {
  if (n >= 100) return n.toLocaleString('es-CO', { maximumFractionDigits: 2 });
  if (n >= 1) return n.toLocaleString('es-CO', { maximumFractionDigits: 4 });
  return n.toLocaleString('es-CO', { maximumSignificantDigits: 4 });
}

/** Tasas de cambio en vivo y convertidor entre cualquier par. */
export function Cambio() {
  const { tasas, inicio, hora, error } = useTasasVivas();
  const [monto, setMonto] = useState('1');
  const [de, setDe] = useState('USD');
  const [a, setA] = useState('COP');
  const [base, setBase] = useState('COP');
  // Reloj de un segundo para que se vea cuán reciente es el dato.
  const [ahora, setAhora] = useState(Date.now);
  useEffect(() => {
    const id = window.setInterval(() => setAhora(Date.now()), 1000);
    return () => window.clearInterval(id);
  }, []);
  const segundos = hora ? Math.max(0, Math.round((ahora - hora.getTime()) / 1000)) : 0;
  // Sin respuesta en 20 s el dato ya no se presenta como en vivo.
  const atrasado = error || segundos > 20;

  // Todas las tasas vienen contra el dólar; los demás pares se calculan cruzando.
  const tasa = (t: Record<string, number>, desde: string, hacia: string) =>
    t[desde] > 0 && t[hacia] > 0 ? t[hacia] / t[desde] : null;

  const unidad = tasa(tasas, de, a);
  const cantidad = Number(monto);
  const resultado = unidad !== null && monto !== '' && cantidad >= 0 ? cantidad * unidad : null;

  const opciones = CODIGOS.map(c => <option key={c} value={c}>{c} · {DIVISAS[c]}</option>);

  return (
    <section className="bg-gray-900/70 backdrop-blur-sm border border-gray-800 rounded-xl p-5 mb-5 flex flex-col gap-4">
      <div className="flex items-center justify-between gap-3 flex-wrap">
        <h2 className="text-sm font-semibold text-gray-100">Cambio en vivo</h2>
        <span role="status" className={`text-[11px] flex items-center gap-1.5 ${atrasado ? 'text-amber-400' : 'text-gray-500'}`}>
          <span className={`w-1.5 h-1.5 rounded-full ${atrasado ? 'bg-amber-400' : 'bg-sage-400 animate-pulse'}`} />
          {!hora ? (error ? 'Sin conexión' : 'Conectando...') : atrasado ? `Sin actualizar desde las ${hora.toLocaleTimeString('es-CO')}` : `En vivo · consultado hace ${segundos} s`}
        </span>
      </div>

      {/* Convertidor */}
      <div className="grid grid-cols-1 sm:grid-cols-[1fr_auto_1fr] items-end gap-2">
        <div className="flex flex-col gap-2">
          <input className={inputCls} type="number" min="0" inputMode="decimal" aria-label="Cantidad"
            value={monto} onChange={e => setMonto(e.target.value)} />
          <select className={selectCls} aria-label="De" value={de} onChange={e => setDe(e.target.value)}>{opciones}</select>
        </div>
        <button type="button" aria-label="Invertir monedas" onClick={() => { setDe(a); setA(de); }}
          className="self-center justify-self-center w-9 h-9 rounded-full bg-gray-800 border border-gray-700 flex items-center justify-center text-gray-300 hover:text-emerald-300 cursor-pointer">
          <ArrowLeftRight className="w-4 h-4" />
        </button>
        <div className="flex flex-col gap-2">
          <output className="rounded-lg bg-gray-950/60 border border-gray-800 px-3 py-2 text-lg font-semibold text-gray-50 tabular-nums break-all">
            {resultado === null ? '—' : formato(resultado)}
          </output>
          <select className={selectCls} aria-label="A" value={a} onChange={e => setA(e.target.value)}>{opciones}</select>
        </div>
      </div>
      {unidad !== null && <p className="text-xs text-gray-500">1 {de} = {formato(unidad)} {a}</p>}

      {/* Tablero */}
      <div className="flex items-center gap-2 text-xs text-gray-500 border-t border-gray-800 pt-4">
        Valor de cada moneda en
        <select aria-label="Moneda del tablero" value={base} onChange={e => setBase(e.target.value)}
          className="rounded-md bg-gray-800 border border-gray-700 text-gray-200 px-2 py-1 cursor-pointer">
          {CODIGOS.map(c => <option key={c} value={c}>{c}</option>)}
        </select>
      </div>
      <div className="grid grid-cols-2 sm:grid-cols-3 gap-2">
        {CODIGOS.filter(c => c !== base).map(c => {
          const precio = tasa(tasas, c, base);
          const antes = tasa(inicio, c, base);
          const cambio = precio !== null && antes !== null ? ((precio - antes) / antes) * 100 : 0;
          return (
            <button key={c} type="button" onClick={() => { setDe(c); setA(base); }} title={`Convertir ${c} a ${base}`}
              className="text-left rounded-lg bg-gray-800/50 border border-gray-800 hover:border-gray-700 px-3 py-2 cursor-pointer">
              <div className="text-[11px] text-gray-500 truncate">{c} · {DIVISAS[c]}</div>
              <div className="text-sm font-semibold text-gray-100 tabular-nums">{precio === null ? '—' : formato(precio)}</div>
              {Math.abs(cambio) >= 0.005 && (
                <div className={`flex items-center gap-0.5 text-[10px] ${cambio > 0 ? 'text-sage-400' : 'text-rose-400'}`}>
                  {cambio > 0 ? <ArrowUpRight className="w-3 h-3" /> : <ArrowDownRight className="w-3 h-3" />}
                  {Math.abs(cambio).toFixed(2)}%
                </div>
              )}
            </button>
          );
        })}
      </div>

      <p className="text-[11px] text-gray-600">
        Tasa media de Coinbase, consultada cada 5 segundos; la fuente mueve el precio aproximadamente cada minuto o menos. No es el precio de compra o venta de ARQ. El % es el cambio desde que abriste esta página.
      </p>
    </section>
  );
}
