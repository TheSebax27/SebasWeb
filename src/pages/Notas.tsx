import { useEffect, useRef, useState } from 'react';
import { Calendar, Heart, LayoutGrid, List, MoreHorizontal, Pencil, Pin, Plus, Search, Trash2 } from 'lucide-react';
import { supabase } from '../supabaseClient';
import { useAuth } from '../context/AuthContext';
import { useAlCambiar } from '../lib/cambios';
import { Nota, CategoriaNota } from '../types';
import { PageHeader, Btn, EmptyState, ConfirmDialog, Skeleton } from '../components/UI';

const COLORES = [
  { valor: '#FEF9C3', label: 'Amarillo' },
  { valor: '#DCFCE7', label: 'Verde' },
  { valor: '#DBEAFE', label: 'Azul' },
  { valor: '#FCE7F3', label: 'Rosa' },
  { valor: '#EDE9FE', label: 'Violeta' },
  { valor: '#FFEDD5', label: 'Naranja' },
  { valor: '#F1F5F9', label: 'Gris' },
  { valor: '#FFFFFF', label: 'Blanco' },
];

const CATEGORIAS: Record<CategoriaNota, { label: string; chip: string }> = {
  personal: { label: '♥ Personal', chip: 'bg-rose-200 text-rose-900' },
  trabajo:  { label: 'Trabajo',    chip: 'bg-sky-200 text-sky-900' },
  ideas:    { label: 'Ideas',      chip: 'bg-amber-200 text-amber-900' },
};

type Filtro = 'todas' | 'favoritas' | CategoriaNota;
const FILTROS: [Filtro, string][] = [
  ['todas', 'Todas'], ['favoritas', 'Favoritas'], ['personal', 'Personales'], ['trabajo', 'Trabajo'], ['ideas', 'Ideas'],
];

interface NE { id: string | null; titulo: string; contenido: string; color: string; categoria: CategoriaNota | ''; etiqueta: string }
const N0: NE = { id: null, titulo: '', contenido: '', color: '#FEF9C3', categoria: '', etiqueta: '' };

const NOTAS_POR_PAG = 12;
const AVISO_SQL = 'Para guardar categorías, favoritas y fijadas ejecuta supabase/notas_v2.sql en Supabase.';
// PostgREST / Postgres cuando la columna todavía no existe.
const faltaColumna = (e: { code?: string } | null) => e?.code === 'PGRST204' || e?.code === '42703';

const leerVista = () => { try { return localStorage.getItem('sebasweb:notas-vista') === 'lista'; } catch { return false; } };

export function Notas() {
  const { puedeEditar } = useAuth();
  const canEdit = puedeEditar('notas');
  const [notas, setNotas]         = useState<Nota[]>([]);
  const [cargando, setCargando]   = useState(true);
  const [editando, setEditando]   = useState<NE | null>(null);
  const [guardando, setGuardando] = useState(false);
  const [pagina, setPagina]       = useState(0);
  const [confirmId, setConfirmId] = useState<string | null>(null);
  const [busqueda, setBusqueda]   = useState('');
  const [filtro, setFiltro]       = useState<Filtro>('todas');
  const [lista, setLista]         = useState(leerVista);
  const [menuId, setMenuId]       = useState<string | null>(null);
  const [aviso, setAviso]         = useState<string | null>(null);
  const tituloRef = useRef<HTMLInputElement>(null);

  async function cargar() {
    try {
      const { data } = await supabase.from('notas').select('*').order('actualizado_en', { ascending: false });
      setNotas((data as Nota[]) ?? []);
    } finally {
      setCargando(false);
    }
  }
  useEffect(() => { cargar(); }, []);
  useAlCambiar('notas', cargar);
  useEffect(() => { if (editando) tituloRef.current?.focus(); }, [editando?.id]);

  const abrir = (n: Nota) => setEditando({
    id: n.id, titulo: n.titulo, contenido: n.contenido ?? '', color: n.color,
    categoria: n.categoria ?? '', etiqueta: n.etiqueta ?? '',
  });

  async function guardar() {
    if (!editando || guardando) return;
    if (!editando.titulo.trim() && !editando.contenido.trim()) { setEditando(null); return; }
    setGuardando(true); setAviso(null);
    const base = { titulo: editando.titulo.trim() || 'Sin título', contenido: editando.contenido.trim() || null, color: editando.color };
    const extras = { categoria: editando.categoria || null, etiqueta: editando.etiqueta.trim() || null };
    const id = editando.id;
    const escribir = (fila: typeof base) => (id
      ? supabase.from('notas').update({ ...fila, actualizado_en: new Date().toISOString() }).eq('id', id)
      : supabase.from('notas').insert(fila));

    let { error } = await escribir({ ...base, ...extras });
    // Sin la migración se guarda igual el texto y el color.
    if (faltaColumna(error)) {
      ({ error } = await escribir(base));
      if (!error && (extras.categoria || extras.etiqueta)) setAviso(AVISO_SQL);
    }
    setGuardando(false);
    if (error) { setAviso(`No se pudo guardar: ${error.message}`); return; }
    if (!id) { setPagina(0); setFiltro('todas'); setBusqueda(''); }
    setEditando(null);
    cargar();
  }

  async function alternar(n: Nota, campo: 'favorita' | 'fijada') {
    setMenuId(null); setAviso(null);
    const { error } = await supabase.from('notas').update({ [campo]: !n[campo] }).eq('id', n.id);
    if (error) { setAviso(faltaColumna(error) ? AVISO_SQL : `No se pudo guardar: ${error.message}`); return; }
    setNotas(p => p.map(x => (x.id === n.id ? { ...x, [campo]: !n[campo] } : x)));
  }

  async function eliminar() {
    if (!confirmId) return;
    const { error } = await supabase.from('notas').delete().eq('id', confirmId);
    if (error) setAviso(`No se pudo eliminar: ${error.message}`);
    else setNotas(p => p.filter(n => n.id !== confirmId));
    if (editando?.id === confirmId) setEditando(null);
    setConfirmId(null);
  }

  function cambiarVista(esLista: boolean) {
    setLista(esLista);
    try { localStorage.setItem('sebasweb:notas-vista', esLista ? 'lista' : 'cuadros'); } catch { /* sin almacenamiento */ }
  }

  const texto = busqueda.trim().toLowerCase();
  const visibles = notas
    .filter(n => filtro === 'todas' || (filtro === 'favoritas' ? n.favorita : n.categoria === filtro))
    .filter(n => !texto || `${n.titulo} ${n.contenido ?? ''} ${n.etiqueta ?? ''}`.toLowerCase().includes(texto))
    .sort((a, b) => Number(b.fijada ?? false) - Number(a.fijada ?? false));
  const totalPags = Math.max(1, Math.ceil(visibles.length / NOTAS_POR_PAG));
  const pag = Math.min(pagina, totalPags - 1);
  const rejilla = lista ? 'flex flex-col gap-2' : 'grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4';
  const iconoBtn = 'p-1.5 rounded-md text-gray-400 hover:text-gray-100 hover:bg-gray-800/60 cursor-pointer';

  return (
    <div className="max-w-6xl mx-auto px-4 sm:px-6 py-8 w-full page-fade">
      <PageHeader num="05 / NOTAS" title="Notas" sub="Apuntes rápidos y pensamientos"
        junto={!cargando && <span className="text-xs px-3 py-1 rounded-full bg-gray-800/60 border border-gray-800 text-gray-400">{notas.length} {notas.length === 1 ? 'nota guardada' : 'notas guardadas'}</span>}
        actions={canEdit && <Btn variant="primary" size="sm" onClick={() => setEditando({ ...N0 })}><Plus className="w-3.5 h-3.5" /> Nueva nota</Btn>}
      />

      {aviso && <p className="mb-4 text-xs text-amber-400" role="alert">{aviso}</p>}

      {/* Búsqueda, filtros y vista */}
      <div className="flex items-center gap-3 flex-wrap mb-6">
        <label className="flex items-center gap-2 w-full sm:w-56 bg-gray-900/70 border border-gray-800 rounded-lg px-3 py-2 focus-within:border-emerald-800">
          <Search className="w-4 h-4 text-gray-500" />
          <input className="bg-transparent outline-none text-sm text-gray-100 placeholder-gray-500 w-full" placeholder="Buscar notas..." aria-label="Buscar notas"
            value={busqueda} onChange={e => { setBusqueda(e.target.value); setPagina(0); }} />
        </label>
        <div className="flex gap-2 flex-wrap">
          {FILTROS.map(([k, label]) => (
            <button key={k} onClick={() => { setFiltro(k); setPagina(0); }}
              className={`text-xs px-3.5 py-2 rounded-full border cursor-pointer transition-colors ${filtro === k ? 'bg-gray-800 border-gray-700 text-gray-50' : 'bg-gray-900/60 border-gray-800 text-gray-400 hover:text-gray-100'}`}>
              {label}
            </button>
          ))}
        </div>
        <div className="ml-auto flex gap-0.5 p-0.5 rounded-lg bg-gray-900/70 border border-gray-800">
          {([[false, LayoutGrid, 'Cuadrícula'], [true, List, 'Lista']] as const).map(([esLista, Ico, label]) => (
            <button key={label} aria-label={label} aria-pressed={lista === esLista} onClick={() => cambiarVista(esLista)}
              className={`p-1.5 rounded-md cursor-pointer ${lista === esLista ? 'bg-gray-800 text-gray-100' : 'text-gray-500 hover:text-gray-300'}`}>
              <Ico className="w-4 h-4" />
            </button>
          ))}
        </div>
      </div>

      {/* Modal */}
      {editando && canEdit && (
        <div className="fixed inset-0 bg-black/60 backdrop-blur-sm flex items-center justify-center z-50 p-4"
          onClick={e => { if (e.target === e.currentTarget) guardar(); }}>
          <div className="w-full max-w-lg rounded-2xl p-6 flex flex-col gap-4 shadow-2xl animate-[slideUp_0.15s_ease]"
            style={{ background: editando.color }}>
            <input ref={tituloRef}
              className="w-full bg-transparent border-none outline-none text-base font-semibold text-gray-900 placeholder-gray-500 py-1"
              placeholder="Título"
              value={editando.titulo} onChange={e => setEditando({ ...editando, titulo: e.target.value })} />
            <textarea
              className="w-full bg-transparent border-none outline-none resize-y text-sm text-gray-800 placeholder-gray-500 leading-relaxed py-1 min-h-[160px]"
              placeholder="Escribe algo..."
              value={editando.contenido} onChange={e => setEditando({ ...editando, contenido: e.target.value })} />
            <div className="flex gap-2 flex-wrap">
              <select aria-label="Categoría" value={editando.categoria}
                onChange={e => setEditando({ ...editando, categoria: e.target.value as CategoriaNota | '' })}
                className="text-xs rounded-lg border border-black/15 bg-white/60 text-gray-900 px-2 py-1.5">
                <option value="">Sin categoría</option>
                <option value="personal">Personal</option>
                <option value="trabajo">Trabajo</option>
                <option value="ideas">Ideas</option>
              </select>
              <input aria-label="Etiqueta" placeholder="Etiqueta (opcional)" maxLength={20} value={editando.etiqueta}
                onChange={e => setEditando({ ...editando, etiqueta: e.target.value })}
                className="text-xs rounded-lg border border-black/15 bg-white/60 text-gray-900 placeholder-gray-500 px-2 py-1.5 outline-none" />
            </div>
            <div className="flex gap-1.5 items-center flex-wrap">
              <span className="text-[10px] text-gray-500 mr-1">Color</span>
              {COLORES.map(c => (
                <button key={c.valor} title={c.label} onClick={() => setEditando({ ...editando, color: c.valor })}
                  className="w-5 h-5 rounded-full cursor-pointer transition-transform hover:scale-110 shrink-0"
                  style={{ background: c.valor, border: editando.color === c.valor ? '2px solid #374151' : '1.5px solid rgba(0,0,0,0.15)' }} />
              ))}
            </div>
            {aviso && <p role="alert" className="text-xs font-medium text-rose-700">{aviso}</p>}
            <div className="flex justify-between items-center pt-1">
              {editando.id
                ? <button className="text-xs text-rose-600 hover:text-rose-800 cursor-pointer" onClick={() => setConfirmId(editando.id)}>Eliminar</button>
                : <div />}
              <div className="flex gap-2">
                <button onClick={() => setEditando(null)}
                  className="text-xs px-3 py-1.5 rounded-lg border border-black/15 text-gray-700 hover:bg-white/50 cursor-pointer">Cancelar</button>
                <button onClick={guardar} disabled={guardando}
                  className="text-xs px-3 py-1.5 rounded-lg bg-gray-900 text-gray-100 hover:bg-gray-800 cursor-pointer disabled:opacity-50">
                  {guardando ? 'Guardando...' : 'Guardar'}
                </button>
              </div>
            </div>
          </div>
        </div>
      )}

      {cargando && (
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
          {Array.from({ length: 8 }).map((_, i) => <Skeleton key={i} className="border border-gray-800 min-h-[165px]" />)}
        </div>
      )}
      {!cargando && visibles.length === 0 && (notas.length > 0 || !canEdit) &&
        <EmptyState message={notas.length === 0 ? 'No hay notas todavía.' : 'Ninguna nota coincide.'} />}

      {!cargando && (
        <div className={rejilla}>
          {visibles.slice(pag * NOTAS_POR_PAG, (pag + 1) * NOTAS_POR_PAG).map(nota => (
            <div key={nota.id} onClick={() => { if (canEdit) abrir(nota); }}
              className={`relative rounded-2xl border p-4 flex flex-col gap-2 card-lift ${lista ? '' : 'min-h-[165px]'} ${canEdit ? 'cursor-pointer' : ''}`}
              style={{ background: `linear-gradient(145deg, ${nota.color}14, ${nota.color}08 55%, ${nota.color}40)`, borderColor: `${nota.color}55` }}>
              <div className="flex items-center gap-2 flex-wrap">
                {nota.categoria && <span className={`text-[10px] font-semibold px-2 py-0.5 rounded-full ${CATEGORIAS[nota.categoria].chip}`}>{CATEGORIAS[nota.categoria].label}</span>}
                {nota.etiqueta && <span className="text-[10px] px-2 py-0.5 rounded-full bg-gray-800/70 border border-gray-700 text-gray-300">{nota.etiqueta}</span>}
                <span className="ml-auto flex items-center gap-2 text-emerald-400">
                  {nota.favorita && <Heart className="w-3.5 h-3.5 fill-current" aria-label="Favorita" />}
                  {nota.fijada && <Pin className="w-3.5 h-3.5 fill-current" aria-label="Fijada" />}
                </span>
              </div>
              {nota.titulo && <div className="text-base font-semibold text-gray-50 leading-snug break-words">{nota.titulo}</div>}
              {nota.contenido && <div className="text-xs text-gray-300 leading-relaxed line-clamp-6 whitespace-pre-line break-words">{nota.contenido}</div>}
              <div className="mt-auto flex items-center gap-1 pt-2">
                <span className="flex items-center gap-1.5 text-[11px] text-gray-500 mr-auto">
                  <Calendar className="w-3.5 h-3.5" />
                  {new Date(nota.actualizado_en).toLocaleDateString('es', { day: 'numeric', month: 'short' })}
                </span>
                {canEdit && (
                  <div className="flex items-center gap-1" onClick={e => e.stopPropagation()}>
                    <button aria-label="Editar" className={iconoBtn} onClick={() => abrir(nota)}><Pencil className="w-3.5 h-3.5" /></button>
                    <button aria-label={nota.favorita ? 'Quitar de favoritas' : 'Marcar favorita'} className={iconoBtn} onClick={() => alternar(nota, 'favorita')}>
                      <Heart className={`w-3.5 h-3.5 ${nota.favorita ? 'fill-current text-emerald-400' : ''}`} />
                    </button>
                    <button aria-label="Más opciones" className={iconoBtn} onClick={() => setMenuId(menuId === nota.id ? null : nota.id)}><MoreHorizontal className="w-3.5 h-3.5" /></button>
                    {menuId === nota.id && (
                      <div className="absolute right-3 bottom-11 z-10 glass-strong rounded-lg py-1 w-32 shadow-2xl">
                        <button className="w-full flex items-center gap-2 px-3 py-1.5 text-xs text-gray-300 hover:bg-gray-800/60 cursor-pointer" onClick={() => alternar(nota, 'fijada')}>
                          <Pin className="w-3.5 h-3.5" /> {nota.fijada ? 'Desfijar' : 'Fijar'}
                        </button>
                        <button className="w-full flex items-center gap-2 px-3 py-1.5 text-xs text-rose-400 hover:bg-rose-950/40 cursor-pointer" onClick={() => { setMenuId(null); setConfirmId(nota.id); }}>
                          <Trash2 className="w-3.5 h-3.5" /> Eliminar
                        </button>
                      </div>
                    )}
                  </div>
                )}
              </div>
            </div>
          ))}
          {canEdit && pag === totalPags - 1 && (
            <button onClick={() => setEditando({ ...N0, categoria: filtro === 'todas' || filtro === 'favoritas' ? '' : filtro })}
              className={`flex items-center justify-center gap-2 rounded-2xl border border-dashed border-gray-700 text-sm text-gray-400 hover:text-gray-100 hover:border-gray-500 cursor-pointer ${lista ? 'py-4' : 'min-h-[165px]'}`}>
              <Plus className="w-4 h-4" /> Crear nueva nota
            </button>
          )}
        </div>
      )}

      {totalPags > 1 && (
        <div className="flex items-center justify-center gap-1 mt-6">
          {Array.from({ length: totalPags }).map((_, i) => (
            <button key={i} onClick={() => setPagina(i)}
              className={`w-7 h-7 rounded-lg text-xs font-medium cursor-pointer ${i === pag ? 'bg-gray-800 text-gray-100' : 'text-gray-600 hover:text-gray-300'}`}>
              {i + 1}
            </button>
          ))}
        </div>
      )}

      <ConfirmDialog
        open={!!confirmId}
        title="Eliminar nota"
        message="Se eliminará esta nota permanentemente."
        onConfirm={eliminar}
        onCancel={() => setConfirmId(null)}
      />
    </div>
  );
}
