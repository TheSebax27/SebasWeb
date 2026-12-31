import { useCallback, useEffect, useMemo, useRef, useState, memo, type FormEvent } from 'react';
import { Clapperboard, Gamepad2, Check, ImagePlus, LayoutGrid, List, Monitor, Pencil, Play, Plus, Search, Trash2 } from 'lucide-react';
import { supabase } from '../supabaseClient';
import { compressImage, fechaLocal, miniatura, precargar } from '../lib/utils';
import { useAuth } from '../context/AuthContext';
import { EntretenimientoItem, TipoEntretenimiento, EstadoEntretenimiento } from '../types';
import { PageHeader, Btn, Field, EmptyState, ConfirmDialog, Icon, LazyImage, Skeleton, Modal, VisorImagen, inputCls, textareaCls, selectCls } from '../components/UI';

/* ── Constantes ─────────────────────────────────────────── */
export const TIPOS: { valor: TipoEntretenimiento; label: string; emoji: string }[] = [
  { valor: 'pelicula', label: 'Películas', emoji: '🎬' },
  { valor: 'serie',    label: 'Series',    emoji: '📺' },
  { valor: 'juego',    label: 'Juegos',    emoji: '🎮' },
];

export const ESTADOS: { valor: EstadoEntretenimiento; label: string; cls: string }[] = [
  { valor: 'quiero',      label: 'Lo quiero',   cls: 'bg-gray-800 text-gray-400 border-gray-700' },
  { valor: 'en_progreso', label: 'En progreso', cls: 'bg-amber-950/50 text-amber-400 border-amber-900' },
  { valor: 'visto',       label: 'Completado',  cls: 'bg-emerald-950/50 text-emerald-400 border-emerald-900' },
];

export const PLATAFORMAS: Record<TipoEntretenimiento, string[]> = {
  pelicula: ['Netflix', 'Prime Video', 'Disney+', 'HBO Max', 'Apple TV+', 'Sala de cine', 'YouTube', 'Otros'],
  serie:    ['Netflix', 'Prime Video', 'Disney+', 'HBO Max', 'Apple TV+', 'YouTube', 'Otros'],
  juego:    ['PS5', 'PS4', 'Xbox', 'PC / Steam', 'Nintendo Switch', 'Mobile', 'Otros'],
};

type Orden = 'reciente' | 'rating' | 'alfa';

function estadoCls(e: EstadoEntretenimiento)   { return ESTADOS.find(x => x.valor === e)?.cls ?? ''; }
function estadoLabel(e: EstadoEntretenimiento) { return ESTADOS.find(x => x.valor === e)?.label ?? e; }

function plataformaCls(p: string): string {
  if (p === 'Netflix')                         return 'bg-red-950/50 text-red-400 border-red-900/60';
  if (p === 'Prime Video')                     return 'bg-cyan-950/50 text-cyan-400 border-cyan-900/60';
  if (p === 'Disney+')                         return 'bg-blue-950/50 text-blue-400 border-blue-900/60';
  if (p === 'HBO Max')                         return 'bg-violet-950/50 text-violet-400 border-violet-900/60';
  if (p === 'Apple TV+')                       return 'bg-gray-800 text-gray-300 border-gray-700';
  if (p === 'PS5' || p === 'PS4')              return 'bg-blue-950/50 text-blue-400 border-blue-900/60';
  if (p === 'Xbox')                            return 'bg-green-950/50 text-green-400 border-green-900/60';
  if (p.includes('Steam') || p.includes('PC')) return 'bg-gray-800 text-gray-300 border-gray-700';
  if (p === 'Nintendo Switch')                 return 'bg-red-950/50 text-red-400 border-red-900/60';
  return 'bg-gray-800 text-gray-500 border-gray-700';
}

/* ── Sub-componentes ────────────────────────────────────── */
function Estrellas({ rating, onChange }: { rating: number | null; onChange?: (v: number) => void }) {
  return (
    <div className="flex gap-0.5">
      {[1, 2, 3, 4, 5].map(n => (
        <span key={n} onClick={() => onChange?.(n)}
          className={`text-sm leading-none transition-colors ${n <= (rating ?? 0) ? 'text-amber-400' : 'text-gray-700'} ${onChange ? 'cursor-pointer hover:text-amber-300' : ''}`}>
          ★
        </span>
      ))}
    </div>
  );
}

interface CardProps {
  item: EntretenimientoItem;
  lista: boolean;
  esAdmin: boolean;
  onEliminar: (item: EntretenimientoItem) => void;
  onEstado: (item: EntretenimientoItem, estado: EstadoEntretenimiento) => void;
  onRating: (item: EntretenimientoItem, rating: number) => void;
  onVer: (item: EntretenimientoItem) => void;
  onEditar: (item: EntretenimientoItem) => void;
}

const ICONO_TIPO = { pelicula: Clapperboard, serie: Monitor, juego: Gamepad2 };
const SINGULAR: Record<TipoEntretenimiento, string> = { pelicula: 'Película', serie: 'Serie', juego: 'Juego' };
const FONDO_TIPO: Record<TipoEntretenimiento, string> = {
  pelicula: 'from-gray-900 via-violet-950/60 to-violet-900/50',
  serie:    'from-gray-900 via-rose-950/50 to-rose-900/40',
  juego:    'from-gray-900 via-indigo-950/60 to-indigo-900/50',
};
const accionCls = 'w-7 h-7 rounded-lg bg-gray-800/70 border border-gray-700/60 flex items-center justify-center cursor-pointer hover:bg-gray-700 transition-colors';

const ItemCard = memo(function ItemCard({ item, lista, esAdmin, onEliminar, onEstado, onRating, onVer, onEditar }: CardProps) {
  const Ico = ICONO_TIPO[item.tipo];

  return (
    <div className={`card-lift bg-gray-900/70 backdrop-blur-sm border border-gray-800 hover:border-violet-900 rounded-xl overflow-hidden flex ${lista ? 'items-center' : 'flex-col'}`}>
      {/* Portada */}
      <div className={`relative shrink-0 ${lista ? '' : 'w-full'}`}>
      <button type="button" disabled={!item.url_portada && !esAdmin} onClick={() => (item.url_portada ? onVer(item) : onEditar(item))} onPointerEnter={() => precargar(item.url_portada)}
        title={item.url_portada ? 'Ver póster' : esAdmin ? 'Agregar portada' : undefined}
        className={`group relative overflow-hidden shrink-0 flex items-center gap-4 p-3 bg-gradient-to-br ${FONDO_TIPO[item.tipo]} ${lista ? 'w-20' : 'w-full h-40'} cursor-pointer disabled:cursor-default`}>
        {item.url_portada && !lista && <img src={miniatura(item.url_portada, 80)} alt="" aria-hidden loading="lazy" decoding="async" className="absolute inset-0 w-full h-full object-cover blur-xl opacity-35" />}
        <span className={`relative shrink-0 rounded-lg overflow-hidden border border-gray-700/70 bg-gray-800/50 ${lista ? 'w-14 h-20' : 'w-[88px] h-full'}`}>
          {item.url_portada
            ? <LazyImage ancho={120} src={item.url_portada} alt={item.titulo} className="w-full h-full object-cover" wrapperClassName="w-full h-full" />
            : <span className="w-full h-full flex items-center justify-center"><Ico className="w-5 h-5 text-gray-600" /></span>}
        </span>
        {!lista && !item.url_portada && <Ico className="relative mx-auto w-12 h-12 text-gray-400" strokeWidth={1.5} />}
        {item.plataforma && !lista && (
          <span className={`absolute top-2 right-2 text-[10px] font-semibold px-1.5 py-0.5 rounded-md border backdrop-blur-sm ${plataformaCls(item.plataforma)}`}>{item.plataforma}</span>
        )}
      </button>
        {esAdmin && item.tipo === 'juego' && !lista && (
          <button type="button" aria-pressed={item.estado === 'visto'} onClick={() => onEstado(item, item.estado === 'visto' ? 'quiero' : 'visto')}
            title={item.estado === 'visto' ? 'Quitar de completados' : 'Marcar como completado'}
            className={`absolute bottom-2 right-2 w-9 h-9 rounded-full border flex items-center justify-center cursor-pointer transition-colors ${item.estado === 'visto' ? 'bg-sage-400 border-sage-400 text-gray-950' : 'bg-gray-950/70 border-gray-600 text-gray-500 hover:text-gray-100'}`}>
            <Check className="w-4 h-4" strokeWidth={3} />
          </button>
        )}
      </div>

      {/* Info */}
      <div className="p-3 flex items-end gap-2 flex-1 min-w-0">
        <div className="flex-1 min-w-0">
          <div className="flex items-center gap-1 text-[11px] text-gray-500">
            {SINGULAR[item.tipo]} •
            {esAdmin ? (
              <select aria-label="Estado" value={item.estado} onChange={e => onEstado(item, e.target.value as EstadoEntretenimiento)}
                className="bg-transparent outline-none cursor-pointer hover:text-gray-200 max-w-[104px]">
                {ESTADOS.map(s => <option key={s.valor} value={s.valor} className="bg-gray-900">{s.label}</option>)}
              </select>
            ) : <span>{estadoLabel(item.estado)}</span>}
          </div>
          <div className="text-sm font-semibold text-gray-100 truncate" title={item.titulo}>{item.titulo}</div>
          <div className="flex items-center gap-2">
            <Estrellas rating={item.rating} onChange={esAdmin ? v => onRating(item, v) : undefined} />
            {item.estado === 'visto' && item.fecha_finalizado && (
              <span className="text-[10px] text-gray-600 truncate">
                {new Date(item.fecha_finalizado + 'T12:00:00').toLocaleDateString('es', { day: 'numeric', month: 'short', year: 'numeric' })}
              </span>
            )}
          </div>
        </div>
        {esAdmin && (
          <div className="flex gap-1 shrink-0">
            <button aria-label="Marcar en progreso" title="Marcar en progreso" className={`${accionCls} text-violet-400`} onClick={() => onEstado(item, 'en_progreso')}><Play className="w-3.5 h-3.5 fill-current" /></button>
            <button aria-label="Editar" title="Editar título, plataforma y portada" className={`${accionCls} text-gray-400`} onClick={() => onEditar(item)}><Pencil className="w-3.5 h-3.5" /></button>
            <button aria-label="Eliminar" title="Eliminar" className={`${accionCls} text-rose-400`} onClick={() => onEliminar(item)}><Trash2 className="w-3.5 h-3.5" /></button>
          </div>
        )}
      </div>
    </div>
  );
});

/* ── Secciones: películas, series y juegos por plataforma ── */
interface Seccion {
  clave: string; titulo: string; tipo: TipoEntretenimiento;
  incluye: (i: EntretenimientoItem) => boolean;
  plataformas?: string[]; // si las tiene, permite anotar juegos rápido
}

const esPlayStation = (i: EntretenimientoItem) => !!i.plataforma?.startsWith('PS');
const esPC = (i: EntretenimientoItem) => i.plataforma === 'PC / Steam';

const SECCIONES: Seccion[] = [
  { clave: 'peliculas', titulo: 'Películas', tipo: 'pelicula', incluye: i => i.tipo === 'pelicula' },
  { clave: 'series', titulo: 'Series', tipo: 'serie', incluye: i => i.tipo === 'serie' },
  { clave: 'ps', titulo: 'Juegos · PlayStation', tipo: 'juego', plataformas: ['PS5', 'PS4'], incluye: i => i.tipo === 'juego' && esPlayStation(i) },
  { clave: 'pc', titulo: 'Juegos · PC', tipo: 'juego', plataformas: ['PC / Steam'], incluye: i => i.tipo === 'juego' && esPC(i) },
  { clave: 'otros', titulo: 'Juegos · Otras plataformas', tipo: 'juego', incluye: i => i.tipo === 'juego' && !esPlayStation(i) && !esPC(i) },
];

function AgregarJuego({ plataformas, onAgregar }: { plataformas: string[]; onAgregar: (titulo: string, plataforma: string) => Promise<boolean> }) {
  const [titulo, setTitulo] = useState('');
  const [plataforma, setPlataforma] = useState(plataformas[0]);
  const [enviando, setEnviando] = useState(false);
  const [fallo, setFallo] = useState(false);

  async function enviar(e: FormEvent) {
    e.preventDefault();
    if (!titulo.trim() || enviando) return;
    setEnviando(true); setFallo(false);
    const ok = await onAgregar(titulo.trim(), plataforma);
    setEnviando(false);
    if (ok) setTitulo(''); else setFallo(true);
  }

  return (
    <form onSubmit={enviar} className="flex flex-wrap items-center gap-2 mb-4">
      <input className="flex-1 min-w-[180px] max-w-sm bg-gray-900/70 border border-gray-800 rounded-lg px-3 py-2 text-sm text-gray-100 placeholder-gray-500 outline-none focus:border-violet-800"
        placeholder="Escribe un juego y pulsa Enter" aria-label="Nombre del juego" value={titulo} onChange={e => setTitulo(e.target.value)} />
      {plataformas.length > 1 && (
        <select aria-label="Consola" className="text-xs rounded-lg bg-gray-900/70 border border-gray-800 text-gray-400 px-2 py-2 cursor-pointer"
          value={plataforma} onChange={e => setPlataforma(e.target.value)}>
          {plataformas.map(p => <option key={p}>{p}</option>)}
        </select>
      )}
      <Btn variant="ghost" size="sm" type="submit" disabled={enviando}><Plus className="w-3.5 h-3.5" /> Anotar</Btn>
      {fallo && <span className="text-xs text-rose-400">No se pudo guardar</span>}
    </form>
  );
}

/* ── Componente principal ───────────────────────────────── */
const FORM0 = { titulo: '', tipo: 'pelicula' as TipoEntretenimiento, estado: 'quiero' as EstadoEntretenimiento, rating: null as number | null, notas: '', plataforma: '' };

export function Entretenimiento() {
  const { puedeEditar } = useAuth();
  const esAdmin = puedeEditar('entretenimiento');

  const [items, setItems]             = useState<EntretenimientoItem[]>([]);
  const [cargando, setCargando]       = useState(true);
  const [estadoF, setEstadoF]         = useState<EstadoEntretenimiento | 'todos'>('todos');
  const [orden, setOrden]             = useState<Orden>('reciente');
  const [tipoF, setTipoF]             = useState<TipoEntretenimiento | 'todo'>('todo');
  const [busqueda, setBusqueda]       = useState('');
  const [lista, setLista]             = useState(false);
  const [mostrarForm, setMostrarForm] = useState(false);
  const [form, setForm]               = useState(FORM0);
  const [portadaFile, setPortadaFile] = useState<File | null>(null);
  const portadaRef                    = useRef<HTMLInputElement>(null);
  const [guardando, setGuardando]     = useState(false);
  const [error, setError]             = useState<string | null>(null);
  const [confirmItem, setConfirmItem] = useState<EntretenimientoItem | null>(null);
  const [viendo, setViendo]           = useState<EntretenimientoItem | null>(null);
  const [editando, setEditando]       = useState<EntretenimientoItem | null>(null);
  const [edicion, setEdicion]         = useState({ titulo: '', plataforma: '', archivo: null as File | null });
  const [errorEdicion, setErrorEdicion] = useState<string | null>(null);

  async function cargar() {
    try {
      const { data } = await supabase.from('entretenimiento').select('*').order('creado_en', { ascending: false });
      setItems((data as EntretenimientoItem[]) ?? []);
    } finally {
      setCargando(false);
    }
  }
  useEffect(() => { cargar(); }, []);

  const filtrados = useMemo(() => {
    const texto = busqueda.trim().toLowerCase();
    let r = items.filter(i => (estadoF === 'todos' || i.estado === estadoF)
      && (tipoF === 'todo' || i.tipo === tipoF)
      && (!texto || i.titulo.toLowerCase().includes(texto)));
    if (orden === 'rating') r = [...r].sort((a, b) => (b.rating ?? 0) - (a.rating ?? 0));
    if (orden === 'alfa')   r = [...r].sort((a, b) => a.titulo.localeCompare(b.titulo, 'es'));
    return r;
  }, [items, estadoF, orden, tipoF, busqueda]);

  async function anotarJuego(titulo: string, plataforma: string) {
    const { error: err } = await supabase.from('entretenimiento').insert({ titulo, tipo: 'juego', estado: 'quiero', plataforma });
    if (err) return false;
    await cargar();
    return true;
  }

  async function guardar() {
    if (!form.titulo.trim()) { setError('El título es obligatorio'); return; }
    setGuardando(true); setError(null);
    const { data: nuevo, error: err } = await supabase.from('entretenimiento').insert({
      titulo: form.titulo.trim(), tipo: form.tipo, estado: form.estado,
      rating: form.rating, notas: form.notas.trim() || null,
      plataforma: form.plataforma || null,
      fecha_finalizado: form.estado === 'visto' ? fechaLocal() : null,
    }).select().single();
    if (err) { setError(err.message); setGuardando(false); return; }
    if (portadaFile && nuevo) await subirPortada(nuevo.id, portadaFile, form.tipo);
    setForm(FORM0); setPortadaFile(null); setMostrarForm(false);
    if (portadaRef.current) portadaRef.current.value = '';
    setGuardando(false);
    cargar();
  }

  async function subirPortada(itemId: string, file: File, tipo: string) {
    const { data: { session } } = await supabase.auth.getSession();
    if (!session) return false;
    const compressed = await compressImage(file, 900, 0.82);
    const fd = new FormData();
    fd.append('item_id', itemId);
    fd.append('portada', compressed);
    fd.append('tipo', tipo);
    const r = await fetch(`${import.meta.env.VITE_SUPABASE_URL}/functions/v1/subir-portada-entretenimiento`, {
      method: 'POST',
      headers: { Authorization: `Bearer ${session.access_token}`, apikey: import.meta.env.VITE_SUPABASE_ANON_KEY as string },
      body: fd,
    }).catch(() => null);
    return !!r?.ok;
  }

  const abrirEdicion = useCallback((item: EntretenimientoItem) => {
    setEdicion({ titulo: item.titulo, plataforma: item.plataforma ?? '', archivo: null });
    setErrorEdicion(null);
    setEditando(item);
  }, []);

  async function guardarEdicion() {
    if (!editando) return;
    if (!edicion.titulo.trim()) { setErrorEdicion('El título es obligatorio'); return; }
    setGuardando(true); setErrorEdicion(null);
    const { error: err } = await supabase.from('entretenimiento')
      .update({ titulo: edicion.titulo.trim(), plataforma: edicion.plataforma || null }).eq('id', editando.id);
    const subida = !err && edicion.archivo ? await subirPortada(editando.id, edicion.archivo, editando.tipo) : true;
    setGuardando(false);
    if (err) { setErrorEdicion(err.message); return; }
    cargar();
    if (!subida) { setErrorEdicion('Se guardaron los datos, pero la imagen no se pudo subir'); return; }
    setEditando(null);
  }

  const actualizarEstado = useCallback(async (item: EntretenimientoItem, estado: EstadoEntretenimiento) => {
    const fecha_finalizado = estado === 'visto' && !item.fecha_finalizado
      ? fechaLocal() : item.fecha_finalizado;
    await supabase.from('entretenimiento').update({ estado, fecha_finalizado }).eq('id', item.id);
    setItems(p => p.map(i => i.id === item.id ? { ...i, estado, fecha_finalizado } : i));
  }, []);

  const actualizarRating = useCallback(async (item: EntretenimientoItem, rating: number) => {
    await supabase.from('entretenimiento').update({ rating }).eq('id', item.id);
    setItems(p => p.map(i => i.id === item.id ? { ...i, rating } : i));
  }, []);

  async function eliminar() {
    if (!confirmItem) return;
    if (confirmItem.drive_file_id) {
      const { data: { session } } = await supabase.auth.getSession();
      if (session) {
        fetch(`${import.meta.env.VITE_SUPABASE_URL}/functions/v1/eliminar-portada-entretenimiento`, {
          method: 'POST',
          headers: { Authorization: `Bearer ${session.access_token}`, apikey: import.meta.env.VITE_SUPABASE_ANON_KEY as string, 'Content-Type': 'application/json' },
          body: JSON.stringify({ item_id: confirmItem.id }),
        }).catch(() => {});
      }
    }
    await supabase.from('entretenimiento').delete().eq('id', confirmItem.id);
    setConfirmItem(null);
    cargar();
  }

  const stats = useMemo(
    () => TIPOS.map(t => ({
      ...t,
      count: items.filter(i => i.tipo === t.valor).length,
      enProgreso: items.filter(i => i.tipo === t.valor && i.estado === 'en_progreso').length,
    })),
    [items],
  );

  const cardProps: Omit<CardProps, 'item' | 'lista'> = useMemo(() => ({
    esAdmin,
    onEliminar: setConfirmItem,
    onEstado: actualizarEstado,
    onRating: actualizarRating,
    onVer: setViendo,
    onEditar: abrirEdicion,
  }), [esAdmin, actualizarEstado, actualizarRating, abrirEdicion]);

  const sinFiltros = estadoF === 'todos' && !busqueda.trim();
  const visibles = SECCIONES
    .filter(s => tipoF === 'todo' || s.tipo === tipoF)
    .map(seccion => {
      const todos = items.filter(seccion.incluye);
      return { seccion, lista: filtrados.filter(seccion.incluye), total: todos.length, hechos: todos.filter(i => i.estado === 'visto').length };
    })
    // Sin filtros siempre se ven las secciones donde se puede agregar; "Otras" solo si tiene algo.
    .filter(s => s.lista.length > 0 || (sinFiltros && esAdmin && s.seccion.clave !== 'otros'));

  return (
    <div className="max-w-6xl mx-auto px-4 sm:px-6 py-8 w-full page-fade">
      <PageHeader
        num="06 / ENTRETENIMIENTO"
        title="Entretenimiento"
        sub="Películas, series y juegos favoritos"
        actions={esAdmin && (
          <Btn variant="primary" size="sm" onClick={() => { setMostrarForm(f => !f); setError(null); }}>
            {mostrarForm ? 'Cancelar' : <><Plus className="w-3.5 h-3.5" /> Agregar</>}
          </Btn>
        )}
      />

      {/* Stats */}
      <div className="grid grid-cols-1 sm:grid-cols-3 gap-4 mb-7">
        {stats.map(s => {
          const Ico = ICONO_TIPO[s.valor];
          return (
            <button key={s.valor} onClick={() => setTipoF(tipoF === s.valor ? 'todo' : s.valor)}
              className="card-lift text-left rounded-2xl border border-violet-900/70 bg-gradient-to-br from-gray-900 to-violet-950/50 p-5 shadow-[0_0_24px_-12px_rgba(139,92,246,0.8)] cursor-pointer">
              <div className="flex items-center justify-between">
                <span className="text-xs uppercase tracking-wider text-gray-400">{s.label}</span>
                <Ico className="w-5 h-5 text-violet-400" />
              </div>
              <div className="flex items-end justify-between mt-2">
                <span className="text-3xl font-bold text-gray-50 tabular-nums">{s.count}</span>
                <span title="En progreso" className="flex items-center gap-1 text-[11px] px-2.5 py-0.5 rounded-full bg-violet-950/60 border border-violet-900 text-violet-300">
                  <Play className="w-3 h-3" />{s.enProgreso}
                </span>
              </div>
            </button>
          );
        })}
      </div>

      {/* Formulario */}
      {mostrarForm && (
        <div className="bg-gray-900/70 backdrop-blur-sm border border-gray-800 rounded-xl p-5 mb-8 flex flex-col gap-4 max-w-lg">
          <Field label="Título">
            <input className={inputCls} placeholder="Nombre..." value={form.titulo} onChange={e => setForm({ ...form, titulo: e.target.value })} autoFocus />
          </Field>
          <Field label="Tipo">
            <div className="flex gap-2">
              {TIPOS.map(t => (
                <button key={t.valor} type="button" onClick={() => setForm({ ...form, tipo: t.valor, plataforma: '' })}
                  className={`flex-1 py-2 text-xs font-medium rounded-lg border cursor-pointer transition-all ${form.tipo === t.valor ? 'bg-emerald-500 border-emerald-500 text-gray-950' : 'bg-transparent border-gray-700 text-gray-400 hover:border-gray-600'}`}>
                  {t.emoji} {t.valor === 'pelicula' ? 'Película' : t.valor === 'serie' ? 'Serie' : 'Juego'}
                </button>
              ))}
            </div>
          </Field>
          <div className="grid grid-cols-2 gap-3">
            <Field label="Plataforma">
              <select className={selectCls} value={form.plataforma} onChange={e => setForm({ ...form, plataforma: e.target.value })}>
                <option value="">Sin especificar</option>
                {PLATAFORMAS[form.tipo].map(p => <option key={p} value={p}>{p}</option>)}
              </select>
            </Field>
            <Field label="Estado">
              <select className={selectCls} value={form.estado} onChange={e => setForm({ ...form, estado: e.target.value as EstadoEntretenimiento })}>
                {ESTADOS.map(s => <option key={s.valor} value={s.valor}>{s.label}</option>)}
              </select>
            </Field>
          </div>
          <Field label="Rating">
            <Estrellas rating={form.rating} onChange={v => setForm({ ...form, rating: v })} />
          </Field>
          <Field label="Notas (opcional)">
            <textarea className={textareaCls} rows={2} value={form.notas} onChange={e => setForm({ ...form, notas: e.target.value })} />
          </Field>
          <Field label="Portada (opcional)">
            <div className="flex items-center gap-2">
              <Btn variant="ghost" size="sm" type="button" onClick={() => portadaRef.current?.click()}>
                {portadaFile ? `📎 ${portadaFile.name}` : 'Seleccionar imagen'}
              </Btn>
              {portadaFile && (
                <button onClick={() => { setPortadaFile(null); if (portadaRef.current) portadaRef.current.value = ''; }}
                  className="text-gray-600 hover:text-gray-400 cursor-pointer">
                  <Icon.X className="w-4 h-4" />
                </button>
              )}
              <input ref={portadaRef} type="file" accept="image/*" hidden onChange={e => setPortadaFile(e.target.files?.[0] ?? null)} />
            </div>
          </Field>
          {error && <p className="text-xs text-rose-400">{error}</p>}
          <Btn variant="primary" onClick={guardar} disabled={guardando}>{guardando ? 'Guardando...' : 'Guardar'}</Btn>
        </div>
      )}

      {/* Filtros, búsqueda y vista */}
      <div className="flex flex-wrap items-center gap-3 mb-6">
        <div className="flex gap-1 p-1 rounded-full bg-gray-900/70 border border-gray-800">
          {([['todo', 'Todo'], ...TIPOS.map(t => [t.valor, t.label])] as [typeof tipoF, string][]).map(([v, l]) => (
            <button key={v} onClick={() => setTipoF(v)}
              className={`text-xs px-3.5 py-1.5 rounded-full font-medium cursor-pointer transition-colors ${tipoF === v ? 'bg-violet-600 text-white' : 'text-gray-400 hover:text-gray-100'}`}>
              {l}
            </button>
          ))}
        </div>
        <select aria-label="Estado" className="text-xs rounded-lg bg-gray-900/70 border border-gray-800 text-gray-400 px-2 py-2 cursor-pointer"
          value={estadoF} onChange={e => setEstadoF(e.target.value as typeof estadoF)}>
          <option value="todos">Todos los estados</option>
          {ESTADOS.map(s => <option key={s.valor} value={s.valor}>{s.label}</option>)}
        </select>
        <select aria-label="Ordenar" className="text-xs rounded-lg bg-gray-900/70 border border-gray-800 text-gray-400 px-2 py-2 cursor-pointer"
          value={orden} onChange={e => setOrden(e.target.value as Orden)}>
          <option value="reciente">Reciente</option>
          <option value="rating">Rating</option>
          <option value="alfa">A–Z</option>
        </select>
        <label className="sm:ml-auto flex items-center gap-2 w-full sm:w-52 bg-gray-900/70 border border-gray-800 rounded-lg px-3 py-2 focus-within:border-violet-800">
          <Search className="w-4 h-4 text-gray-500" />
          <input className="bg-transparent outline-none text-sm text-gray-100 placeholder-gray-500 w-full" placeholder="Buscar título..." aria-label="Buscar título"
            value={busqueda} onChange={e => setBusqueda(e.target.value)} />
        </label>
        <div className="flex gap-0.5 p-0.5 rounded-lg bg-gray-900/70 border border-gray-800">
          {([[false, LayoutGrid, 'Cuadrícula'], [true, List, 'Lista']] as const).map(([esLista, Ico, label]) => (
            <button key={label} aria-label={label} aria-pressed={lista === esLista} onClick={() => setLista(esLista)}
              className={`p-1.5 rounded-md cursor-pointer ${lista === esLista ? 'bg-gray-800 text-gray-100' : 'text-gray-500 hover:text-gray-300'}`}>
              <Ico className="w-4 h-4" />
            </button>
          ))}
        </div>
      </div>

      {/* Contenido */}
      {cargando ? (
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
          {Array.from({ length: 8 }).map((_, i) => <Skeleton key={i} className="border border-gray-800 h-60" />)}
        </div>
      ) : visibles.length === 0 ? (
        <EmptyState message="No hay elementos con estos filtros." />
      ) : (
        visibles.map(({ seccion, lista: elementos, total, hechos }) => {
          const Ico = ICONO_TIPO[seccion.tipo];
          return (
            <section key={seccion.clave} className="mb-10">
              <div className="flex items-center gap-3 mb-4">
                <Ico className="w-5 h-5 text-violet-400 shrink-0" />
                <h2 className="text-lg font-bold text-gray-50">{seccion.titulo}</h2>
                <span className="ml-auto text-xs text-gray-500 tabular-nums">{hechos} de {total} completados</span>
                <span aria-hidden className="hidden sm:block w-32 h-1.5 rounded-full bg-gray-800 overflow-hidden">
                  <span className="block h-full bg-sage-400" style={{ width: `${total ? (hechos / total) * 100 : 0}%` }} />
                </span>
              </div>

              {esAdmin && seccion.plataformas && <AgregarJuego plataformas={seccion.plataformas} onAgregar={anotarJuego} />}

              {elementos.length === 0 && !seccion.plataformas && <p className="text-xs text-gray-600 mb-3">Todavía no hay nada aquí.</p>}
              <div className={lista ? 'flex flex-col gap-2' : 'grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4'}>
                {elementos.map(item => <ItemCard key={item.id} item={item} lista={lista} {...cardProps} />)}
                {esAdmin && !seccion.plataformas && seccion.clave !== 'otros' && (
                  <button onClick={() => { setForm({ ...FORM0, tipo: seccion.tipo }); setError(null); setMostrarForm(true); window.scrollTo({ top: 0, behavior: 'smooth' }); }}
                    className={`rounded-xl border border-dashed border-gray-700 text-gray-500 hover:text-gray-200 hover:border-violet-700 flex flex-col items-center justify-center gap-2 cursor-pointer ${lista ? 'py-4' : 'min-h-[240px]'}`}>
                    <ImagePlus className="w-7 h-7" />
                    <span className="text-sm font-semibold text-gray-300">{seccion.tipo === 'pelicula' ? 'Nueva película' : 'Nueva serie'}</span>
                  </button>
                )}
              </div>
            </section>
          );
        })
      )}

      <VisorImagen src={viendo?.url_portada ?? null} titulo={viendo?.titulo ?? ''} onClose={() => setViendo(null)}
        detalle={viendo ? [SINGULAR[viendo.tipo], viendo.plataforma, estadoLabel(viendo.estado), viendo.rating ? '★'.repeat(viendo.rating) : null].filter(Boolean).join(' · ') : undefined} />

      <Modal open={!!editando} titulo="Editar título" onClose={() => setEditando(null)}>
        {editando && (<>
          <Field label="Título">
            <input className={inputCls} value={edicion.titulo} onChange={e => setEdicion({ ...edicion, titulo: e.target.value })} />
          </Field>
          <Field label="Plataforma">
            <select className={selectCls} value={edicion.plataforma} onChange={e => setEdicion({ ...edicion, plataforma: e.target.value })}>
              <option value="">Sin especificar</option>
              {PLATAFORMAS[editando.tipo].map(p => <option key={p} value={p}>{p}</option>)}
            </select>
          </Field>
          <Field label={editando.url_portada ? 'Cambiar portada' : 'Agregar portada'}>
            <input type="file" accept="image/*" className="text-xs text-gray-400 file:mr-3 file:rounded-lg file:border-0 file:bg-gray-800 file:px-3 file:py-2 file:text-gray-200 file:cursor-pointer"
              onChange={e => setEdicion({ ...edicion, archivo: e.target.files?.[0] ?? null })} />
          </Field>
          {errorEdicion && <p className="text-xs text-rose-400">{errorEdicion}</p>}
          <Btn variant="primary" onClick={guardarEdicion} disabled={guardando}>{guardando ? 'Guardando...' : 'Guardar cambios'}</Btn>
        </>)}
      </Modal>

      <ConfirmDialog
        open={!!confirmItem}
        title={`Eliminar "${confirmItem?.titulo}"`}
        message="Se eliminará este ítem y su portada de Drive permanentemente."
        onConfirm={eliminar}
        onCancel={() => setConfirmItem(null)}
      />
    </div>
  );
}
