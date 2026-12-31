import { useEffect, useRef, useState } from 'react';
import { Link, useNavigate, useParams } from 'react-router-dom';
import { supabase } from '../supabaseClient';
import { compressImage } from '../lib/utils';
import { useAuth } from '../context/AuthContext';
import { Modulo, Submodulo, SubmoduloFoto } from '../types';
import { PageHeader, Btn, Field, EmptyState, ConfirmDialog, Icon, Skeleton, inputCls, textareaCls, Cargando } from '../components/UI';
import { FotoTarjeta, precargarMiniaturas, useVisorGaleria } from '../components/GaleriaFotos';

const FOTOS_POR_PAG = 12;

export function SubmoduloDetalle() {
  const { id, subId } = useParams<{ id: string; subId: string }>();
  const { puedeEditar } = useAuth();
  const canEdit = puedeEditar('galeria');
  const navigate = useNavigate();

  const [modulo,    setModulo]    = useState<Modulo | null>(null);
  const [submodulo, setSubmodulo] = useState<Submodulo | null>(null);

  // Fotos paginadas
  const [fotos,         setFotos]         = useState<SubmoduloFoto[]>([]);
  const [totalFotos,    setTotalFotos]     = useState(0);
  const [pagina,        setPagina]         = useState(0);
  const [cargandoFotos, setCargandoFotos] = useState(true);
  const [busqueda,      setBusqueda]       = useState('');

  // Subir foto
  const [subiendo,   setSubiendo]   = useState(false);
  const [uploadError, setUploadError] = useState<string | null>(null);
  const [descripcion, setDescripcion] = useState('');
  const [archivo,    setArchivo]    = useState<File | null>(null);
  const inputRef = useRef<HTMLInputElement>(null);

  // Editar sub-tablero
  const [editandoSub, setEditandoSub] = useState(false);
  const [editNombre,  setEditNombre]  = useState('');
  const [editDesc,    setEditDesc]    = useState('');
  const [guardandoSub, setGuardandoSub] = useState(false);

  // Eliminar sub-tablero
  const [confirmEliminarSub, setConfirmEliminarSub] = useState(false);

  // Fotos: editar descripción / eliminar
  const [editandoFoto, setEditandoFoto] = useState<string | null>(null);
  const [fotoDescEdit, setFotoDescEdit] = useState('');
  const [confirmFoto,  setConfirmFoto]  = useState<SubmoduloFoto | null>(null);

  const buscarSeq = useRef(0);
  const debounceRef = useRef<ReturnType<typeof setTimeout> | null>(null);

  /* ── Carga de fotos paginada (con búsqueda opcional) ── */
  async function cargarFotos(pag: number, q = busqueda) {
    const seq = ++buscarSeq.current;
    setCargandoFotos(true);
    try {
      const desde = pag * FOTOS_POR_PAG;
      const hasta  = desde + FOTOS_POR_PAG - 1;

      let query = supabase
        .from('submodulo_fotos')
        .select('*', { count: 'exact' })
        .eq('submodulo_id', subId!)
        .order('orden')
        .range(desde, hasta);

      if (q.trim()) {
        query = query.ilike('descripcion', `%${q.trim()}%`);
      }

      const { data, count } = await query;
      if (seq !== buscarSeq.current) return; // respuesta obsoleta (llegó después de una búsqueda más reciente)
      setFotos((data as SubmoduloFoto[]) ?? []);
      setTotalFotos(count ?? 0);
    } finally {
      if (seq === buscarSeq.current) setCargandoFotos(false);
    }
  }

  async function cargarMeta() {
    const [{ data: moduloData }, { data: subData }] = await Promise.all([
      supabase.from('modulos').select('*').eq('id', id!).single(),
      supabase.from('submodulos').select('*').eq('id', subId!).single(),
    ]);
    setModulo(moduloData as Modulo);
    setSubmodulo(subData as Submodulo);
  }

  useEffect(() => {
    if (!id || !subId) return;
    cargarMeta();
    cargarFotos(0, '');
  }, [id, subId]);

  function irAPagina(pag: number) {
    setPagina(pag);
    cargarFotos(pag, busqueda);
  }

  function buscar(q: string) {
    setBusqueda(q);
    if (debounceRef.current) clearTimeout(debounceRef.current);
    debounceRef.current = setTimeout(() => {
      setPagina(0);
      cargarFotos(0, q);
    }, 300);
  }

  useEffect(() => () => { if (debounceRef.current) clearTimeout(debounceRef.current); }, []);

  const totalPaginas = Math.ceil(totalFotos / FOTOS_POR_PAG);

  const visor = useVisorGaleria({
    fotos, pagina, porPagina: FOTOS_POR_PAG, total: totalFotos, irAPagina, nombre: submodulo?.nombre ?? '',
  });

  // Con la página ya a la vista, se adelantan las miniaturas de la siguiente.
  useEffect(() => {
    const desde = (pagina + 1) * FOTOS_POR_PAG;
    if (!subId || desde >= totalFotos) return;
    let consulta = supabase.from('submodulo_fotos').select('url_publica').eq('submodulo_id', subId);
    if (busqueda.trim()) consulta = consulta.ilike('descripcion', `%${busqueda.trim()}%`);
    const espera = window.setTimeout(() => {
      consulta.order('orden').range(desde, desde + FOTOS_POR_PAG - 1)
        .then(({ data }) => precargarMiniaturas((data ?? []).map(f => f.url_publica)));
    }, 800);
    return () => window.clearTimeout(espera);
  }, [fotos]);

  /* ── Subir foto ── */
  async function subirFoto() {
    if (!archivo || !subId) return;
    const { data: { session } } = await supabase.auth.getSession();
    if (!session) { setUploadError('Sesión expirada'); return; }
    setSubiendo(true); setUploadError(null);
    const compressed = await compressImage(archivo, 1200, 0.82);
    const formData = new FormData();
    formData.append('submodulo_id', subId);
    formData.append('foto', compressed);
    formData.append('descripcion', descripcion.trim());
    try {
      const resp = await fetch(`${import.meta.env.VITE_SUPABASE_URL}/functions/v1/subir-foto-submodulo`, {
        method: 'POST',
        headers: { Authorization: `Bearer ${session.access_token}`, apikey: import.meta.env.VITE_SUPABASE_ANON_KEY as string },
        body: formData,
      });
      if (!resp.ok) { const c = await resp.json().catch(() => null); setUploadError(c?.error ?? 'Error al subir'); return; }
      setDescripcion(''); setArchivo(null);
      if (inputRef.current) inputRef.current.value = '';
      // Ir a última página
      const nuevoTotal = totalFotos + 1;
      const ultimaPag  = Math.ceil(nuevoTotal / FOTOS_POR_PAG) - 1;
      setPagina(ultimaPag);
      await cargarFotos(ultimaPag, busqueda);
    } catch { setUploadError('Error de conexión'); }
    finally { setSubiendo(false); }
  }

  /* ── Editar sub-tablero ── */
  function iniciarEdicion() {
    if (!submodulo) return;
    setEditNombre(submodulo.nombre);
    setEditDesc(submodulo.descripcion ?? '');
    setEditandoSub(true);
  }
  async function guardarSub() {
    if (!editNombre.trim() || !subId) return;
    setGuardandoSub(true);
    await supabase.from('submodulos').update({ nombre: editNombre.trim(), descripcion: editDesc.trim() || null }).eq('id', subId);
    setGuardandoSub(false);
    setEditandoSub(false);
    cargarMeta();
  }

  /* ── Eliminar sub-tablero ── */
  async function eliminarSubmodulo() {
    if (!subId) return;
    await supabase.from('submodulos').delete().eq('id', subId);
    navigate(`/tableros/${id}`);
  }

  /* ── Fotos: editar descripción ── */
  async function guardarDescFoto(fotoId: string) {
    await supabase.from('submodulo_fotos').update({ descripcion: fotoDescEdit.trim() || null }).eq('id', fotoId);
    setEditandoFoto(null);
    cargarFotos(pagina, busqueda);
  }

  /* ── Fotos: eliminar ── */
  async function eliminarFoto() {
    if (!confirmFoto) return;
    const { data: { session } } = await supabase.auth.getSession();
    if (session) {
      await fetch(`${import.meta.env.VITE_SUPABASE_URL}/functions/v1/eliminar-foto`, {
        method: 'POST',
        headers: { Authorization: `Bearer ${session.access_token}`, apikey: import.meta.env.VITE_SUPABASE_ANON_KEY as string, 'Content-Type': 'application/json' },
        body: JSON.stringify({ foto_id: confirmFoto.id, tipo: 'submodulo' }),
      });
    }
    setConfirmFoto(null);
    const paginaDespues = fotos.length === 1 && pagina > 0 ? pagina - 1 : pagina;
    if (paginaDespues !== pagina) setPagina(paginaDespues);
    await cargarFotos(paginaDespues, busqueda);
  }

  if (!submodulo) return <Cargando />;

  return (
    <div className="max-w-6xl mx-auto px-4 sm:px-6 py-8 w-full page-fade">
      {/* Breadcrumb */}
      <div className="flex items-center gap-2 text-xs text-gray-600 mb-5">
        <Link to="/tableros" className="hover:text-gray-400 transition-colors">Tableros</Link>
        <span className="text-gray-700">›</span>
        <Link to={`/tableros/${id}`} className="hover:text-gray-400 transition-colors">{modulo?.nombre ?? '...'}</Link>
        <span className="text-gray-700">›</span>
        <span className="text-gray-400">{submodulo.nombre}</span>
      </div>

      {/* Header */}
      {editandoSub ? (
        <div className="mb-8 pb-6 border-b border-gray-800 flex flex-col gap-3 max-w-lg">
          <input className={inputCls} value={editNombre} onChange={e => setEditNombre(e.target.value)} placeholder="Nombre del sub-tablero" autoFocus />
          <textarea className={textareaCls} rows={2} value={editDesc} onChange={e => setEditDesc(e.target.value)} placeholder="Descripción (opcional)" />
          <div className="flex gap-2">
            <Btn variant="primary" size="sm" onClick={guardarSub} disabled={guardandoSub}>{guardandoSub ? 'Guardando...' : 'Guardar'}</Btn>
            <Btn variant="ghost" size="sm" onClick={() => setEditandoSub(false)}>Cancelar</Btn>
          </div>
        </div>
      ) : (
        <PageHeader
          num="01 / SUB-MÓDULOS"
          title={submodulo.nombre}
          sub={submodulo.descripcion ?? undefined}
          actions={canEdit && (
            <>
              <Btn variant="ghost" size="sm" onClick={iniciarEdicion}><Icon.Pencil className="w-3.5 h-3.5" /> Editar</Btn>
              <Btn variant="ghost" size="sm" onClick={() => setConfirmEliminarSub(true)} className="!text-rose-400 !border-rose-900 hover:!bg-rose-950">
                <Icon.Trash className="w-3.5 h-3.5" /> Eliminar
              </Btn>
            </>
          )}
        />
      )}

      {/* Subir foto */}
      {canEdit && (
        <div className="bg-gray-900/70 backdrop-blur-sm border border-gray-800 rounded-xl p-5 mb-8 max-w-md flex flex-col gap-4">
          <p className="text-[10px] font-semibold tracking-widest uppercase text-gray-500">Agregar foto</p>
          <Field label="Descripción (opcional)">
            <input className={inputCls} type="text" placeholder="Ej. Vista frontal" value={descripcion} onChange={e => setDescripcion(e.target.value)} />
          </Field>
          <div className="flex items-center gap-2 flex-wrap">
            <Btn variant="ghost" size="sm" type="button" onClick={() => inputRef.current?.click()}>
              {archivo ? `📎 ${archivo.name}` : 'Seleccionar imagen'}
            </Btn>
            <input ref={inputRef} type="file" accept="image/*" onChange={e => { setArchivo(e.target.files?.[0] ?? null); setUploadError(null); }} hidden />
            {archivo && (
              <Btn variant="primary" size="sm" type="button" onClick={subirFoto} disabled={subiendo}>
                {subiendo ? 'Subiendo...' : 'Subir'}
              </Btn>
            )}
          </div>
          {uploadError && <p className="text-xs text-rose-400">{uploadError}</p>}
        </div>
      )}

      {/* Barra: contador + búsqueda */}
      <div className="flex items-center justify-between gap-3 mb-4 flex-wrap">
        <div className="flex items-center gap-3">
          <p className="text-[10px] font-semibold tracking-widest uppercase text-gray-500">
            Fotos
            {totalFotos > 0 && <span className="ml-1.5 text-gray-700 font-normal normal-case tracking-normal">({totalFotos})</span>}
          </p>
          {totalPaginas > 1 && (
            <span className="text-[10px] text-gray-600">
              {pagina * FOTOS_POR_PAG + 1}–{Math.min((pagina + 1) * FOTOS_POR_PAG, totalFotos)} de {totalFotos}
            </span>
          )}
        </div>

        {/* Búsqueda por descripción */}
        <div className="relative">
          <input
            className={`${inputCls} pl-8 w-52`}
            placeholder="Buscar por descripción..."
            value={busqueda}
            onChange={e => buscar(e.target.value)}
          />
          <svg className="w-3.5 h-3.5 absolute left-2.5 top-1/2 -translate-y-1/2 text-gray-600 pointer-events-none" fill="none" stroke="currentColor" strokeWidth="2" viewBox="0 0 24 24">
            <circle cx="11" cy="11" r="8"/><path d="m21 21-4.35-4.35"/>
          </svg>
          {busqueda && (
            <button onClick={() => buscar('')} className="absolute right-2.5 top-1/2 -translate-y-1/2 text-gray-600 hover:text-gray-300 cursor-pointer">
              <Icon.X className="w-3.5 h-3.5" />
            </button>
          )}
        </div>
      </div>

      {/* Galería de fotos */}
      {cargandoFotos ? (
        <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-4 gap-3">
          {Array.from({ length: FOTOS_POR_PAG }).map((_, i) => (
            <Skeleton key={i} className="border border-gray-800 aspect-square" />
          ))}
        </div>
      ) : fotos.length === 0 ? (
        <EmptyState message={busqueda ? `Sin resultados para "${busqueda}".` : 'Todavía no hay fotos en este sub-tablero.'} />
      ) : (
        <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-4 gap-3">
          {fotos.map((f, i) => (
            <div key={f.id} className="card-lift bg-gray-900/70 backdrop-blur-sm border border-gray-800 rounded-xl overflow-hidden group relative">
              {canEdit && (
                <button
                  onClick={() => setConfirmFoto(f)}
                  className="absolute top-2 right-2 z-10 opacity-0 group-hover:opacity-100 w-7 h-7 bg-gray-950/80 hover:bg-rose-950 rounded-lg flex items-center justify-center text-gray-400 hover:text-rose-400 transition-all cursor-pointer"
                >
                  <Icon.Trash className="w-3.5 h-3.5" />
                </button>
              )}
              <FotoTarjeta url={f.url_publica} alt={f.descripcion ?? submodulo.nombre} prioridad={i < 4} onVer={() => visor.ver(i)} />

              {editandoFoto === f.id ? (
                <div className="px-2 py-2 border-t border-gray-800 flex gap-1.5">
                  <input
                    className={`${inputCls} text-xs py-1`}
                    value={fotoDescEdit}
                    onChange={e => setFotoDescEdit(e.target.value)}
                    onKeyDown={e => { if (e.key === 'Enter') guardarDescFoto(f.id); if (e.key === 'Escape') setEditandoFoto(null); }}
                    autoFocus
                  />
                  <button onClick={() => guardarDescFoto(f.id)} className="text-emerald-400 hover:text-emerald-300 cursor-pointer shrink-0"><Icon.Check className="w-4 h-4" /></button>
                  <button onClick={() => setEditandoFoto(null)} className="text-gray-600 hover:text-gray-400 cursor-pointer shrink-0"><Icon.X className="w-4 h-4" /></button>
                </div>
              ) : (
                (f.descripcion || canEdit) && (
                  <div
                    className={`px-3 py-2 border-t border-gray-800 flex items-center justify-between gap-2 ${canEdit ? 'cursor-pointer hover:bg-gray-800/40' : ''} transition-colors`}
                    onClick={() => { if (canEdit) { setEditandoFoto(f.id); setFotoDescEdit(f.descripcion ?? ''); } }}
                  >
                    <span className="text-xs text-gray-400 truncate">{f.descripcion || <span className="text-gray-700 italic">Sin descripción</span>}</span>
                    {canEdit && <Icon.Pencil className="w-3 h-3 text-gray-600 shrink-0" />}
                  </div>
                )
              )}
            </div>
          ))}
        </div>
      )}

      {/* Paginación */}
      {totalPaginas > 1 && (
        <div className="flex items-center justify-center gap-2 mt-6">
          <button
            onClick={() => irAPagina(pagina - 1)}
            disabled={pagina === 0}
            className="w-8 h-8 rounded-lg border border-gray-800 flex items-center justify-center text-gray-400 hover:text-gray-200 hover:border-gray-700 disabled:opacity-30 disabled:cursor-not-allowed transition-colors cursor-pointer"
          >‹</button>
          <div className="flex gap-1">
            {Array.from({ length: totalPaginas }).map((_, i) => (
              <button key={i} onClick={() => irAPagina(i)}
                className={`w-7 h-7 rounded-lg text-xs font-medium transition-colors cursor-pointer ${i === pagina ? 'bg-gray-800 text-gray-100' : 'text-gray-600 hover:text-gray-300'}`}>
                {i + 1}
              </button>
            ))}
          </div>
          <button
            onClick={() => irAPagina(pagina + 1)}
            disabled={pagina >= totalPaginas - 1}
            className="w-8 h-8 rounded-lg border border-gray-800 flex items-center justify-center text-gray-400 hover:text-gray-200 hover:border-gray-700 disabled:opacity-30 disabled:cursor-not-allowed transition-colors cursor-pointer"
          >›</button>
        </div>
      )}

      {/* Dialogs */}
      {visor.visor}
      <ConfirmDialog
        open={confirmEliminarSub}
        title={`Eliminar sub-tablero "${submodulo.nombre}"`}
        message="Se eliminarán el sub-tablero y todas sus fotos permanentemente. Esta acción no se puede deshacer."
        onConfirm={eliminarSubmodulo}
        onCancel={() => setConfirmEliminarSub(false)}
      />
      <ConfirmDialog
        open={!!confirmFoto}
        title="Eliminar foto"
        message="Se eliminará esta foto permanentemente. El archivo seguirá en Drive pero no aparecerá en la app."
        onConfirm={eliminarFoto}
        onCancel={() => setConfirmFoto(null)}
      />
    </div>
  );
}
