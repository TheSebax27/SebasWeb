import { useCallback, useEffect, useMemo, useState } from 'react';
import { Check, MapPin, CalendarDays, Music, Pencil, Trash2, Trophy, Undo2 } from 'lucide-react';
import { supabase } from '../supabaseClient';
import { compressImage, miniatura, precargar } from '../lib/utils';
import { useAuth } from '../context/AuthContext';
import { Concierto, Partido, EstadoAsistencia } from '../types';
import { PageHeader, Btn, Field, EmptyState, ConfirmDialog, StatTile, LazyImage, Skeleton, Modal, VisorImagen, inputCls, textareaCls } from '../components/UI';
import { AlbumBoletas } from '../components/Boletas';

type TabEventos = 'conciertos' | 'partidos' | 'album';
type TablaEvento = 'conciertos' | 'partidos';

function fmtFecha(iso: string) {
  return new Date(iso + 'T12:00:00').toLocaleDateString('es', { day: 'numeric', month: 'short', year: 'numeric' });
}

function asistenciaBadge(estado: EstadoAsistencia) {
  return estado === 'fui'
    ? <span className="text-[10px] font-semibold px-2 py-0.5 rounded-full bg-emerald-950/60 text-emerald-400 border border-emerald-900">✓ Fui</span>
    : <span className="text-[10px] font-semibold px-2 py-0.5 rounded-full bg-amber-950/60 text-amber-400 border border-amber-900">⭐ Quiero ir</span>;
}

/* ── Tarjeta de evento (mismo estilo que Entretenimiento) ── */
const accionCls = 'w-7 h-7 rounded-lg bg-gray-800/70 border border-gray-700/60 flex items-center justify-center cursor-pointer hover:bg-gray-700 transition-colors';

interface Vista {
  url: string | null; titulo: string; subtitulo: string | null; lugar: string;
  fecha: string | null; extra: string | null; notas: string | null; estado: EstadoAsistencia;
}

function TarjetaEvento({ v, tipo, esAdmin, onVer, onEditar, onToggle, onEliminar }: {
  v: Vista; tipo: TablaEvento; esAdmin: boolean;
  onVer: () => void; onEditar: () => void; onToggle: () => void; onEliminar: () => void;
}) {
  const Ico = tipo === 'conciertos' ? Music : Trophy;
  return (
    <div className="card-lift bg-gray-900/70 backdrop-blur-sm border border-gray-800 hover:border-violet-900 rounded-xl overflow-hidden flex flex-col">
      <button type="button" disabled={!v.url && !esAdmin} onClick={v.url ? onVer : onEditar} onPointerEnter={() => precargar(v.url)}
        title={v.url ? 'Ver póster' : esAdmin ? 'Agregar foto' : undefined}
        className={`relative overflow-hidden w-full h-44 flex items-center justify-center p-3 bg-gradient-to-br cursor-pointer disabled:cursor-default ${tipo === 'conciertos' ? 'from-gray-900 via-violet-950/60 to-violet-900/50' : 'from-gray-900 via-rose-950/50 to-rose-900/40'}`}>
        {v.url ? (<>
          <img src={miniatura(v.url, 80)} alt="" aria-hidden loading="lazy" decoding="async" className="absolute inset-0 w-full h-full object-cover blur-xl opacity-40" />
          <span className="relative h-full w-[104px] rounded-lg overflow-hidden border border-gray-700/70">
            <LazyImage ancho={140} src={v.url} alt={v.titulo} className="w-full h-full object-cover" wrapperClassName="w-full h-full" />
          </span>
        </>) : <Ico className="w-12 h-12 text-gray-500" strokeWidth={1.5} />}
        <span className="absolute top-2 right-2">{asistenciaBadge(v.estado)}</span>
      </button>

      <div className="p-3 flex flex-col gap-1.5 flex-1">
        <div>
          <p className="text-sm font-semibold text-gray-100 truncate" title={v.titulo}>{v.titulo}</p>
          {v.subtitulo && <p className="text-xs text-violet-400 truncate" title={v.subtitulo}>{v.subtitulo}</p>}
        </div>
        {v.lugar && <p className="flex items-center gap-1.5 text-[11px] text-gray-500"><MapPin className="w-3 h-3 shrink-0" /><span className="truncate">{v.lugar}</span></p>}
        {v.notas && <p className="text-[11px] text-gray-600 italic line-clamp-2">{v.notas}</p>}
        <div className="flex items-center gap-2 mt-auto pt-1">
          <div className="flex-1 min-w-0 flex items-center gap-2 text-[11px] text-gray-500">
            {v.fecha && <span className="flex items-center gap-1.5 truncate"><CalendarDays className="w-3 h-3 shrink-0" />{fmtFecha(v.fecha)}</span>}
            {v.extra && <span className="font-semibold text-amber-400">{v.extra}</span>}
          </div>
          {esAdmin && (
            <div className="flex gap-1 shrink-0">
              <button aria-label="Cambiar estado" title={v.estado === 'fui' ? 'Marcar como quiero ir' : 'Marcar como fui'} className={`${accionCls} text-violet-400`} onClick={onToggle}>
                {v.estado === 'fui' ? <Undo2 className="w-3.5 h-3.5" /> : <Check className="w-3.5 h-3.5" />}
              </button>
              <button aria-label="Editar" title="Editar datos y foto" className={`${accionCls} text-gray-400`} onClick={onEditar}><Pencil className="w-3.5 h-3.5" /></button>
              <button aria-label="Eliminar" title="Eliminar" className={`${accionCls} text-rose-400`} onClick={onEliminar}><Trash2 className="w-3.5 h-3.5" /></button>
            </div>
          )}
        </div>
      </div>
    </div>
  );
}

const vistaConcierto = (c: Concierto): Vista => ({
  url: c.url_portada, titulo: c.artista, subtitulo: c.tour_festival, lugar: [c.lugar, c.ciudad].filter(Boolean).join(', '),
  fecha: c.fecha, extra: null, notas: c.notas, estado: c.estado,
});
const vistaPartido = (p: Partido): Vista => ({
  url: p.url_portada, titulo: p.equipo_local && p.equipo_visitante ? `${p.equipo_local} vs ${p.equipo_visitante}` : p.descripcion,
  subtitulo: p.competicion, lugar: [p.estadio, p.ciudad].filter(Boolean).join(', '),
  fecha: p.fecha, extra: p.resultado && p.estado === 'fui' ? p.resultado : null, notas: p.notas, estado: p.estado,
});

function CampoFoto({ actual, onFile }: { actual: string | null; onFile: (f: File | null) => void }) {
  return (
    <Field label={actual ? 'Cambiar foto' : 'Foto (opcional)'}>
      <input type="file" accept="image/*" onChange={e => onFile(e.target.files?.[0] ?? null)}
        className="text-xs text-gray-400 file:mr-3 file:rounded-lg file:border-0 file:bg-gray-800 file:px-3 file:py-2 file:text-gray-200 file:cursor-pointer" />
    </Field>
  );
}

/* ── Filtro (hoisted: evita recrear el tipo de componente en cada render) ── */
function FiltroBadge({ valor, actual, onSet }: { valor: EstadoAsistencia | 'todos'; actual: EstadoAsistencia | 'todos'; onSet: () => void }) {
  const activo = valor === actual;
  const cls = activo
    ? valor === 'todos'      ? 'bg-gray-600 border-gray-600 text-gray-100'
    : valor === 'fui'        ? 'bg-emerald-950 text-emerald-400 border-emerald-900'
    : 'bg-amber-950 text-amber-400 border-amber-900'
    : 'bg-transparent border-gray-800 text-gray-600 hover:text-gray-400';
  const label = valor === 'todos' ? 'Todos' : valor === 'fui' ? '✓ Fui' : '⭐ Quiero ir';
  return (
    <button onClick={onSet} className={`text-xs px-3 py-1.5 rounded-full border cursor-pointer transition-all font-medium ${cls}`}>
      {label}
    </button>
  );
}

/* ── Form constants ─────────────────────────────────────── */
const CONCIERTO0 = { artista: '', tour_festival: '', lugar: '', ciudad: '', fecha: '', estado: 'quiero_ir' as EstadoAsistencia, notas: '' };
const PARTIDO0   = { descripcion: '', equipo_local: '', equipo_visitante: '', competicion: '', estadio: '', ciudad: '', fecha: '', resultado: '', estado: 'quiero_ir' as EstadoAsistencia, notas: '' };

/* ── Componente principal ───────────────────────────────── */
export function Eventos() {
  const { puedeEditar } = useAuth();
  const esAdmin = puedeEditar('eventos');
  const [tab, setTab] = useState<TabEventos>('conciertos');

  /* ── Conciertos ── */
  const [conciertos,     setConciertos]     = useState<Concierto[]>([]);
  const [cargC,          setCargC]          = useState(true);
  const [showFormC,      setShowFormC]      = useState(false);
  const [formC,          setFormC]          = useState(CONCIERTO0);
  const [guardandoC,     setGuardandoC]     = useState(false);
  const [errC,           setErrC]           = useState<string | null>(null);
  const [confirmC,       setConfirmC]       = useState<Concierto | null>(null);
  const [filtroC,        setFiltroC]        = useState<EstadoAsistencia | 'todos'>('todos');
  const [editC,          setEditC]          = useState<Concierto | null>(null);

  /* ── Partidos ── */
  const [partidos,       setPartidos]       = useState<Partido[]>([]);
  const [cargP,          setCargP]          = useState(true);
  const [showFormP,      setShowFormP]      = useState(false);
  const [formP,          setFormP]          = useState(PARTIDO0);
  const [guardandoP,     setGuardandoP]     = useState(false);
  const [errP,           setErrP]           = useState<string | null>(null);
  const [confirmP,       setConfirmP]       = useState<Partido | null>(null);
  const [filtroP,        setFiltroP]        = useState<EstadoAsistencia | 'todos'>('todos');
  const [editP,          setEditP]          = useState<Partido | null>(null);
  const [foto,           setFoto]           = useState<File | null>(null);
  const [viendo,         setViendo]         = useState<Vista | null>(null);

  async function cargarConciertos() {
    try {
      const { data } = await supabase.from('conciertos').select('*').order('fecha', { ascending: false, nullsFirst: false });
      setConciertos((data as Concierto[]) ?? []);
    } finally {
      setCargC(false);
    }
  }
  async function cargarPartidos() {
    try {
      const { data } = await supabase.from('partidos').select('*').order('fecha', { ascending: false, nullsFirst: false });
      setPartidos((data as Partido[]) ?? []);
    } finally {
      setCargP(false);
    }
  }

  useEffect(() => { cargarConciertos(); cargarPartidos(); }, []);

  /* ── Helpers Drive ── */
  async function subirFotoEvento(itemId: string, tabla: TablaEvento, file: File) {
    const { data: { session } } = await supabase.auth.getSession();
    if (!session) return false;
    const compressed = await compressImage(file, 900, 0.82);
    const fd = new FormData();
    fd.append('item_id', itemId);
    fd.append('tabla', tabla);
    fd.append('foto', compressed);
    const r = await fetch(`${import.meta.env.VITE_SUPABASE_URL}/functions/v1/subir-foto-evento`, {
      method: 'POST',
      headers: { Authorization: `Bearer ${session.access_token}`, apikey: import.meta.env.VITE_SUPABASE_ANON_KEY as string },
      body: fd,
    }).catch(() => null);
    return !!r?.ok;
  }

  async function eliminarFotoEvento(itemId: string, tabla: TablaEvento) {
    const { data: { session } } = await supabase.auth.getSession();
    if (!session) return;
    await fetch(`${import.meta.env.VITE_SUPABASE_URL}/functions/v1/eliminar-foto-evento`, {
      method: 'POST',
      headers: { Authorization: `Bearer ${session.access_token}`, apikey: import.meta.env.VITE_SUPABASE_ANON_KEY as string, 'Content-Type': 'application/json' },
      body: JSON.stringify({ item_id: itemId, tabla }),
    }).catch(() => {});
  }

  function abrirConcierto(c: Concierto | null) {
    setEditC(c); setFoto(null); setErrC(null);
    setFormC(c ? { artista: c.artista, tour_festival: c.tour_festival ?? '', lugar: c.lugar ?? '', ciudad: c.ciudad ?? '', fecha: c.fecha ?? '', estado: c.estado, notas: c.notas ?? '' } : CONCIERTO0);
    setShowFormC(true);
  }
  function abrirPartido(p: Partido | null) {
    setEditP(p); setFoto(null); setErrP(null);
    setFormP(p ? { descripcion: p.equipo_local && p.equipo_visitante ? '' : p.descripcion, equipo_local: p.equipo_local ?? '', equipo_visitante: p.equipo_visitante ?? '', competicion: p.competicion ?? '', estadio: p.estadio ?? '', ciudad: p.ciudad ?? '', fecha: p.fecha ?? '', resultado: p.resultado ?? '', estado: p.estado, notas: p.notas ?? '' } : PARTIDO0);
    setShowFormP(true);
  }

  /* ── CRUD Conciertos ── */
  async function guardarConcierto() {
    if (!formC.artista.trim()) { setErrC('El artista es obligatorio'); return; }
    setGuardandoC(true); setErrC(null);
    const datos = {
      artista: formC.artista.trim(),
      tour_festival: formC.tour_festival.trim() || null,
      lugar: formC.lugar.trim() || null,
      ciudad: formC.ciudad.trim() || null,
      fecha: formC.fecha || null,
      estado: formC.estado,
      notas: formC.notas.trim() || null,
    };
    const { data, error } = editC
      ? await supabase.from('conciertos').update(datos).eq('id', editC.id).select().single()
      : await supabase.from('conciertos').insert(datos).select().single();
    if (error) { setGuardandoC(false); setErrC(error.message); return; }
    const subida = foto ? await subirFotoEvento(data.id, 'conciertos', foto) : true;
    setGuardandoC(false);
    cargarConciertos();
    // Si falla la foto se sigue editando el mismo registro, para no duplicarlo.
    if (!subida) { setEditC(data as Concierto); setErrC('Se guardaron los datos, pero la foto no se pudo subir'); return; }
    setShowFormC(false);
  }

  const toggleEstadoConcierto = useCallback(async (c: Concierto) => {
    const nuevo: EstadoAsistencia = c.estado === 'fui' ? 'quiero_ir' : 'fui';
    await supabase.from('conciertos').update({ estado: nuevo }).eq('id', c.id);
    setConciertos(p => p.map(x => x.id === c.id ? { ...x, estado: nuevo } : x));
  }, []);

  async function eliminarConcierto() {
    if (!confirmC) return;
    if (confirmC.drive_file_id) await eliminarFotoEvento(confirmC.id, 'conciertos');
    await supabase.from('conciertos').delete().eq('id', confirmC.id);
    setConfirmC(null); cargarConciertos();
  }

  /* ── CRUD Partidos ── */
  async function guardarPartido() {
    if (!formP.descripcion.trim() && !formP.equipo_local.trim()) { setErrP('El nombre o los equipos son obligatorios'); return; }
    setGuardandoP(true); setErrP(null);
    const desc = formP.equipo_local.trim() && formP.equipo_visitante.trim()
      ? `${formP.equipo_local.trim()} vs ${formP.equipo_visitante.trim()}`
      : formP.descripcion.trim() || `${formP.equipo_local.trim()} vs ...`;
    const datos = {
      descripcion: desc,
      equipo_local: formP.equipo_local.trim() || null,
      equipo_visitante: formP.equipo_visitante.trim() || null,
      competicion: formP.competicion.trim() || null,
      estadio: formP.estadio.trim() || null,
      ciudad: formP.ciudad.trim() || null,
      fecha: formP.fecha || null,
      resultado: formP.resultado.trim() || null,
      estado: formP.estado,
      notas: formP.notas.trim() || null,
    };
    const { data, error } = editP
      ? await supabase.from('partidos').update(datos).eq('id', editP.id).select().single()
      : await supabase.from('partidos').insert(datos).select().single();
    if (error) { setGuardandoP(false); setErrP(error.message); return; }
    const subida = foto ? await subirFotoEvento(data.id, 'partidos', foto) : true;
    setGuardandoP(false);
    cargarPartidos();
    if (!subida) { setEditP(data as Partido); setErrP('Se guardaron los datos, pero la foto no se pudo subir'); return; }
    setShowFormP(false);
  }

  const toggleEstadoPartido = useCallback(async (p: Partido) => {
    const nuevo: EstadoAsistencia = p.estado === 'fui' ? 'quiero_ir' : 'fui';
    await supabase.from('partidos').update({ estado: nuevo }).eq('id', p.id);
    setPartidos(prev => prev.map(x => x.id === p.id ? { ...x, estado: nuevo } : x));
  }, []);

  async function eliminarPartido() {
    if (!confirmP) return;
    if (confirmP.drive_file_id) await eliminarFotoEvento(confirmP.id, 'partidos');
    await supabase.from('partidos').delete().eq('id', confirmP.id);
    setConfirmP(null); cargarPartidos();
  }

  const conciertosFiltrados = useMemo(
    () => filtroC === 'todos' ? conciertos : conciertos.filter(c => c.estado === filtroC),
    [conciertos, filtroC],
  );
  const partidosFiltrados = useMemo(
    () => filtroP === 'todos' ? partidos : partidos.filter(p => p.estado === filtroP),
    [partidos, filtroP],
  );

  const statsC = useMemo(() => ({
    fui: conciertos.filter(c => c.estado === 'fui').length,
    quiero: conciertos.filter(c => c.estado === 'quiero_ir').length,
  }), [conciertos]);
  const statsP = useMemo(() => ({
    fui: partidos.filter(p => p.estado === 'fui').length,
    quiero: partidos.filter(p => p.estado === 'quiero_ir').length,
  }), [partidos]);

  return (
    <div className="max-w-6xl mx-auto px-4 sm:px-6 py-8 w-full page-fade">
      <PageHeader
        num="07 / EVENTOS"
        title="Eventos"
        sub="Conciertos y partidos — los que fui y los que quiero ir"
        actions={esAdmin && tab !== 'album' && (
          tab === 'conciertos'
            ? <Btn variant="primary" size="sm" onClick={() => abrirConcierto(null)}>+ Agregar concierto</Btn>
            : <Btn variant="primary" size="sm" onClick={() => abrirPartido(null)}>+ Agregar partido</Btn>
        )}
      />

      {/* Tabs */}
      <div className="flex gap-1 bg-gray-900/50 p-1 rounded-xl border border-gray-800 mb-6">
        {([
          { key: 'conciertos', label: '🎵 Conciertos', badge: statsC.quiero },
          { key: 'partidos',   label: '⚽ Partidos',   badge: statsP.quiero },
          { key: 'album',      label: '🎟️ Álbum',      badge: 0 },
        ] as const).map(t => (
          <button key={t.key} onClick={() => setTab(t.key)}
            className={`flex-1 py-2 text-xs font-medium rounded-lg transition-all cursor-pointer flex items-center justify-center gap-1.5 ${tab === t.key ? 'bg-gray-800 text-gray-100 shadow-sm' : 'text-gray-600 hover:text-gray-400'}`}>
            {t.label}
            {t.badge > 0 && (
              <span className="inline-flex items-center justify-center w-4 h-4 rounded-full bg-amber-500 text-gray-950 text-[9px] font-bold">{t.badge}</span>
            )}
          </button>
        ))}
      </div>

      {/* ══ TAB CONCIERTOS ══ */}
      {tab === 'conciertos' && (
        <>
          <div className="grid grid-cols-3 gap-3 mb-6">
            <StatTile label="Total" value={conciertos.length} />
            <StatTile label="✓ Fui" value={statsC.fui} />
            <StatTile label="⭐ Quiero ir" value={statsC.quiero} />
          </div>

          <Modal open={showFormC} titulo={editC ? 'Editar concierto' : 'Nuevo concierto'} onClose={() => setShowFormC(false)}>
              <div className="grid grid-cols-2 rounded-lg overflow-hidden border border-gray-700">
                {(['fui', 'quiero_ir'] as EstadoAsistencia[]).map(s => (
                  <button key={s} onClick={() => setFormC({ ...formC, estado: s })}
                    className={`py-2.5 text-sm font-medium cursor-pointer transition-colors ${formC.estado === s
                      ? s === 'fui' ? 'bg-emerald-950 text-emerald-400' : 'bg-amber-950 text-amber-400'
                      : 'bg-transparent text-gray-500 hover:text-gray-300'}`}>
                    {s === 'fui' ? '✓ Fui' : '⭐ Quiero ir'}
                  </button>
                ))}
              </div>
              <Field label="Artista / Cantante">
                <input className={inputCls} placeholder="Ej. Bad Bunny, Taylor Swift..." value={formC.artista} onChange={e => setFormC({ ...formC, artista: e.target.value })} autoFocus />
              </Field>
              <Field label="Tour / Festival (opcional)">
                <input className={inputCls} placeholder="Ej. Most Wanted Tour, Lollapalooza..." value={formC.tour_festival} onChange={e => setFormC({ ...formC, tour_festival: e.target.value })} />
              </Field>
              <div className="grid grid-cols-2 gap-3">
                <Field label="Lugar / Recinto">
                  <input className={inputCls} placeholder="Estadio, teatro..." value={formC.lugar} onChange={e => setFormC({ ...formC, lugar: e.target.value })} />
                </Field>
                <Field label="Ciudad">
                  <input className={inputCls} placeholder="Bogotá, Madrid..." value={formC.ciudad} onChange={e => setFormC({ ...formC, ciudad: e.target.value })} />
                </Field>
              </div>
              <Field label="Fecha">
                <input className={inputCls} type="date" value={formC.fecha} onChange={e => setFormC({ ...formC, fecha: e.target.value })} />
              </Field>
              <Field label="Notas (opcional)">
                <textarea className={textareaCls} rows={2} value={formC.notas} onChange={e => setFormC({ ...formC, notas: e.target.value })} />
              </Field>
              <CampoFoto actual={editC?.url_portada ?? null} onFile={setFoto} />
              {errC && <p className="text-xs text-rose-400">{errC}</p>}
              <Btn variant="primary" onClick={guardarConcierto} disabled={guardandoC}>{guardandoC ? 'Guardando...' : editC ? 'Guardar cambios' : 'Registrar concierto'}</Btn>
          </Modal>

          <div className="flex gap-1.5 mb-5">
            {(['todos', 'fui', 'quiero_ir'] as const).map(v => (
              <FiltroBadge key={v} valor={v} actual={filtroC} onSet={() => setFiltroC(v)} />
            ))}
          </div>

          {cargC ? (
            <div className="flex flex-col gap-3">
              {Array.from({ length: 3 }).map((_, i) => (
                <Skeleton key={i} className="border border-gray-800 h-20" />
              ))}
            </div>
          ) : conciertosFiltrados.length === 0 ? (
            <EmptyState message="No hay conciertos registrados." />
          ) : (
            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
              {conciertosFiltrados.map(c => (
                <TarjetaEvento key={c.id} v={vistaConcierto(c)} tipo="conciertos" esAdmin={esAdmin}
                  onVer={() => setViendo(vistaConcierto(c))} onEditar={() => abrirConcierto(c)}
                  onToggle={() => toggleEstadoConcierto(c)} onEliminar={() => setConfirmC(c)} />
              ))}
            </div>
          )}
        </>
      )}

      {/* ══ TAB PARTIDOS ══ */}
      {tab === 'partidos' && (
        <>
          <div className="grid grid-cols-3 gap-3 mb-6">
            <StatTile label="Total" value={partidos.length} />
            <StatTile label="✓ Fui" value={statsP.fui} />
            <StatTile label="⭐ Quiero ir" value={statsP.quiero} />
          </div>

          <Modal open={showFormP} titulo={editP ? 'Editar partido' : 'Nuevo partido'} onClose={() => setShowFormP(false)}>
              <div className="grid grid-cols-2 rounded-lg overflow-hidden border border-gray-700">
                {(['fui', 'quiero_ir'] as EstadoAsistencia[]).map(s => (
                  <button key={s} onClick={() => setFormP({ ...formP, estado: s })}
                    className={`py-2.5 text-sm font-medium cursor-pointer transition-colors ${formP.estado === s
                      ? s === 'fui' ? 'bg-emerald-950 text-emerald-400' : 'bg-amber-950 text-amber-400'
                      : 'bg-transparent text-gray-500 hover:text-gray-300'}`}>
                    {s === 'fui' ? '✓ Fui' : '⭐ Quiero ir'}
                  </button>
                ))}
              </div>
              <div className="grid grid-cols-2 gap-3">
                <Field label="Equipo local">
                  <input className={inputCls} placeholder="Real Madrid..." value={formP.equipo_local} onChange={e => setFormP({ ...formP, equipo_local: e.target.value })} autoFocus />
                </Field>
                <Field label="Equipo visitante">
                  <input className={inputCls} placeholder="Barcelona..." value={formP.equipo_visitante} onChange={e => setFormP({ ...formP, equipo_visitante: e.target.value })} />
                </Field>
              </div>
              <Field label="Descripción (si no hay equipos definidos)">
                <input className={inputCls} placeholder="Ej. Final Copa Libertadores 2024..." value={formP.descripcion} onChange={e => setFormP({ ...formP, descripcion: e.target.value })} />
              </Field>
              <Field label="Competición / torneo">
                <input className={inputCls} placeholder="La Liga, Champions, Copa..." value={formP.competicion} onChange={e => setFormP({ ...formP, competicion: e.target.value })} />
              </Field>
              <div className="grid grid-cols-2 gap-3">
                <Field label="Estadio">
                  <input className={inputCls} placeholder="Bernabéu, Camp Nou..." value={formP.estadio} onChange={e => setFormP({ ...formP, estadio: e.target.value })} />
                </Field>
                <Field label="Ciudad">
                  <input className={inputCls} placeholder="Madrid, Barcelona..." value={formP.ciudad} onChange={e => setFormP({ ...formP, ciudad: e.target.value })} />
                </Field>
              </div>
              <div className="grid grid-cols-2 gap-3">
                <Field label="Fecha">
                  <input className={inputCls} type="date" value={formP.fecha} onChange={e => setFormP({ ...formP, fecha: e.target.value })} />
                </Field>
                <Field label="Resultado (si ya fue)">
                  <input className={inputCls} placeholder="2 - 1" value={formP.resultado} onChange={e => setFormP({ ...formP, resultado: e.target.value })} />
                </Field>
              </div>
              <Field label="Notas (opcional)">
                <textarea className={textareaCls} rows={2} value={formP.notas} onChange={e => setFormP({ ...formP, notas: e.target.value })} />
              </Field>
              <CampoFoto actual={editP?.url_portada ?? null} onFile={setFoto} />
              {errP && <p className="text-xs text-rose-400">{errP}</p>}
              <Btn variant="primary" onClick={guardarPartido} disabled={guardandoP}>{guardandoP ? 'Guardando...' : editP ? 'Guardar cambios' : 'Registrar partido'}</Btn>
          </Modal>

          <div className="flex gap-1.5 mb-5">
            {(['todos', 'fui', 'quiero_ir'] as const).map(v => (
              <FiltroBadge key={v} valor={v} actual={filtroP} onSet={() => setFiltroP(v)} />
            ))}
          </div>

          {cargP ? (
            <div className="flex flex-col gap-3">
              {Array.from({ length: 3 }).map((_, i) => (
                <Skeleton key={i} className="border border-gray-800 h-20" />
              ))}
            </div>
          ) : partidosFiltrados.length === 0 ? (
            <EmptyState message="No hay partidos registrados." />
          ) : (
            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
              {partidosFiltrados.map(p => (
                <TarjetaEvento key={p.id} v={vistaPartido(p)} tipo="partidos" esAdmin={esAdmin}
                  onVer={() => setViendo(vistaPartido(p))} onEditar={() => abrirPartido(p)}
                  onToggle={() => toggleEstadoPartido(p)} onEliminar={() => setConfirmP(p)} />
              ))}
            </div>
          )}
        </>
      )}

      {/* ══ ÁLBUM DE BOLETAS ══ */}
      {tab === 'album' && (cargC || cargP ? (
        <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
          {Array.from({ length: 4 }).map((_, i) => <Skeleton key={i} className="border border-gray-800 h-40" />)}
        </div>
      ) : (
        <AlbumBoletas onVer={b => setViendo({ ...b, notas: null, estado: b.fui ? 'fui' : 'quiero_ir' })}
          boletas={[
            ...conciertos.map(c => ({ ...vistaConcierto(c), id: c.id, tipo: 'conciertos' as const, fui: c.estado === 'fui' })),
            ...partidos.map(p => ({ ...vistaPartido(p), id: p.id, tipo: 'partidos' as const, fui: p.estado === 'fui' })),
          ]} />
      ))}

      {/* Dialogs */}
      <VisorImagen src={viendo?.url ?? null} titulo={viendo?.titulo ?? ''} onClose={() => setViendo(null)}
        detalle={viendo ? [viendo.subtitulo, viendo.lugar, viendo.fecha ? fmtFecha(viendo.fecha) : null].filter(Boolean).join(' · ') : undefined} />
      <ConfirmDialog
        open={!!confirmC}
        title={`Eliminar concierto de ${confirmC?.artista}`}
        message="Se eliminará este registro y su foto permanentemente."
        onConfirm={eliminarConcierto}
        onCancel={() => setConfirmC(null)}
      />
      <ConfirmDialog
        open={!!confirmP}
        title={`Eliminar partido "${confirmP?.descripcion}"`}
        message="Se eliminará este registro y su foto permanentemente."
        onConfirm={eliminarPartido}
        onCancel={() => setConfirmP(null)}
      />
    </div>
  );
}
