/* Álbum de boletas: cada concierto o partido como una entrada coleccionable. */
import { useState } from 'react';
import { Music, Trophy } from 'lucide-react';
import { LazyImage, EmptyState } from './UI';

export interface Boleta {
  id: string;
  tipo: 'conciertos' | 'partidos';
  url: string | null;
  titulo: string;
  subtitulo: string | null;
  lugar: string;
  fecha: string | null;
  extra: string | null;
  fui: boolean;
}

const COLOR = {
  conciertos: { borde: 'border-violet-800/70', fondo: 'from-violet-950/70', texto: 'text-violet-300', nombre: 'Concierto' },
  partidos:   { borde: 'border-emerald-800/70', fondo: 'from-emerald-950/70', texto: 'text-emerald-300', nombre: 'Partido' },
};

/** Código de barras decorativo: cada evento tiene siempre el mismo. */
function Barras({ id }: { id: string }) {
  return (
    <div aria-hidden className="flex items-stretch justify-center gap-px h-6 w-full overflow-hidden opacity-60">
      {[...id.replace(/-/g, '').slice(0, 22)].map((c, i) => (
        <span key={i} className="bg-gray-100" style={{ width: (c.charCodeAt(0) % 3) + 1 }} />
      ))}
    </div>
  );
}

function Entrada({ b, numero, onVer }: { b: Boleta; numero: number | null; onVer: () => void }) {
  const c = COLOR[b.tipo];
  const Ico = b.tipo === 'conciertos' ? Music : Trophy;
  const fecha = b.fecha ? new Date(b.fecha + 'T12:00:00') : null;
  const muesca = 'absolute w-5 h-5 rounded-full bg-gray-950 -left-2.5';

  return (
    <button type="button" onClick={onVer} disabled={!b.url} title={b.url ? 'Ver foto' : undefined}
      className={`card-lift flex w-full h-40 text-left rounded-2xl overflow-hidden border bg-gradient-to-r ${c.fondo} to-gray-900 ${c.borde} cursor-pointer disabled:cursor-default ${b.fui ? '' : 'border-dashed opacity-60 grayscale'}`}>
      <div className="relative w-24 sm:w-28 shrink-0 bg-gray-900/60 flex items-center justify-center">
        {b.url
          ? <LazyImage ancho={140} src={b.url} alt="" className="w-full h-full object-cover" wrapperClassName="w-full h-full" />
          : <Ico className="w-9 h-9 text-gray-600" strokeWidth={1.5} />}
      </div>

      <div className="flex-1 min-w-0 p-3 sm:p-4 flex flex-col">
        <span className={`text-[9px] font-bold uppercase tracking-[0.2em] ${c.texto}`}>{c.nombre}</span>
        <span className="mt-1 text-base sm:text-lg font-bold leading-tight text-gray-50 line-clamp-2">{b.titulo}</span>
        {b.subtitulo && <span className={`text-xs truncate ${c.texto}`}>{b.subtitulo}</span>}
        <span className="mt-auto text-[11px] text-gray-400 truncate">{b.lugar}</span>
        {b.extra && <span className="text-[11px] font-semibold text-amber-400">{b.extra}</span>}
      </div>

      {/* Talón desprendible */}
      <div className="relative w-20 sm:w-24 shrink-0 border-l-2 border-dashed border-gray-700 flex flex-col items-center justify-between px-2 py-3">
        <span aria-hidden className={`${muesca} -top-2.5`} />
        <span aria-hidden className={`${muesca} -bottom-2.5`} />
        <span className="text-[9px] font-mono text-gray-500">{numero ? `N.º ${String(numero).padStart(3, '0')}` : 'PENDIENTE'}</span>
        <span className="flex flex-col items-center leading-none">
          <span className="text-3xl font-black text-gray-50 tabular-nums">{fecha ? fecha.getDate() : '?'}</span>
          {fecha && <span className="mt-1 text-[10px] uppercase tracking-widest text-gray-400">{fecha.toLocaleDateString('es', { month: 'short' }).replace('.', '')} {fecha.getFullYear()}</span>}
        </span>
        <Barras id={b.id} />
      </div>
    </button>
  );
}

export function AlbumBoletas({ boletas, onVer }: { boletas: Boleta[]; onVer: (b: Boleta) => void }) {
  const [tipo, setTipo] = useState<'todo' | Boleta['tipo']>('todo');
  const porFecha = (a: Boleta, b: Boleta) => (b.fecha ?? '').localeCompare(a.fecha ?? '');

  // El número sigue el orden en que se vivieron, sin importar el filtro.
  const coleccion = boletas.filter(b => b.fui).sort(porFecha);
  const numero = new Map(coleccion.map((b, i) => [b.id, coleccion.length - i]));

  const visibles = boletas.filter(b => tipo === 'todo' || b.tipo === tipo).sort(porFecha);
  const grupos = new Map<string, Boleta[]>();
  for (const b of visibles.filter(x => x.fui)) {
    const anio = b.fecha?.slice(0, 4) ?? 'Sin fecha';
    grupos.set(anio, [...(grupos.get(anio) ?? []), b]);
  }
  const pendientes = visibles.filter(b => !b.fui);
  if (pendientes.length) grupos.set('Por coleccionar', pendientes);

  return (
    <>
      <div className="flex flex-wrap items-center justify-between gap-3 mb-6">
        <p className="text-sm text-gray-400">
          <strong className="text-2xl text-gray-50 tabular-nums mr-1.5">{coleccion.length}</strong>
          {coleccion.length === 1 ? 'boleta coleccionada' : 'boletas coleccionadas'}
        </p>
        <div className="flex gap-1 p-1 rounded-full bg-gray-900/70 border border-gray-800">
          {([['todo', 'Todas'], ['conciertos', 'Conciertos'], ['partidos', 'Partidos']] as const).map(([v, l]) => (
            <button key={v} onClick={() => setTipo(v)}
              className={`text-xs px-3.5 py-1.5 rounded-full font-medium cursor-pointer transition-colors ${tipo === v ? 'bg-violet-600 text-white' : 'text-gray-400 hover:text-gray-100'}`}>
              {l}
            </button>
          ))}
        </div>
      </div>

      {grupos.size === 0 && <EmptyState message="Todavía no hay boletas. Marca un evento como «Fui» para coleccionarlo." />}

      {[...grupos].map(([anio, lista]) => (
        <section key={anio} className="mb-8">
          <h2 className="text-xs font-semibold uppercase tracking-[0.2em] text-gray-500 mb-3">{anio}</h2>
          <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
            {lista.map(b => <Entrada key={b.id} b={b} numero={numero.get(b.id) ?? null} onVer={() => onVer(b)} />)}
          </div>
        </section>
      ))}
    </>
  );
}
