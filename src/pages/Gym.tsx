import { useEffect, useState } from 'react';
import { Calendar, Check, ChevronDown, Dumbbell, Plus, SquarePen } from 'lucide-react';
import { fechaLocal } from '../lib/utils';
import { supabase } from '../supabaseClient';
import { useAuth } from '../context/AuthContext';
import { Rutina, DiaRutina, EjercicioRutina } from '../types';
import { PageHeader, Btn, Field, EmptyState, ConfirmDialog, Skeleton, inputCls } from '../components/UI';

/* ── Conversiones ── */
const KG_TO_LBS = 2.20462;
const LBS_TO_KG = 0.453592;
function kgToLbs(kg: number) { return +(kg * KG_TO_LBS).toFixed(1); }
function lbsToKg(lbs: number) { return +(lbs * LBS_TO_KG).toFixed(1); }
function fmtPeso(valor: number, unidad: 'kg' | 'lbs') {
  if (unidad === 'kg') return { principal: `${valor} kg`, conversion: `${kgToLbs(valor)} lbs` };
  return { principal: `${valor} lbs`, conversion: `${lbsToKg(valor)} kg` };
}

/* ── Estado inicial de formularios ── */
const FR = { nombre: '', descripcion: '' };
const FD = { nombre: '' };
const FE = { nombre: '', series: '3', reps: '10', peso: '', unidad: 'kg' as 'kg' | 'lbs', notas: '' };

/* ── Botón toggle kg / lbs ── */
function UnitToggle({ value, onChange }: { value: 'kg' | 'lbs'; onChange: (u: 'kg' | 'lbs') => void }) {
  return (
    <div className="flex rounded-lg overflow-hidden border border-gray-700 h-9 shrink-0">
      {(['kg', 'lbs'] as const).map(u => (
        <button key={u} type="button" onClick={() => onChange(u)}
          className={`px-3 text-xs font-semibold cursor-pointer transition-colors duration-150 ${value === u ? 'bg-emerald-500 text-gray-950' : 'bg-transparent text-gray-500 hover:text-gray-300'}`}>
          {u}
        </button>
      ))}
    </div>
  );
}

/* ── Formulario de peso (reutilizado en crear y editar) ── */
function CampoPeso({ valor, unidad, onChange }: {
  valor: string;
  unidad: 'kg' | 'lbs';
  onChange: (campo: 'peso' | 'unidad', v: string) => void;
}) {
  const num = parseFloat(valor);
  const preview = !isNaN(num) && num > 0
    ? (unidad === 'kg' ? `= ${kgToLbs(num)} lbs` : `= ${lbsToKg(num)} kg`)
    : null;

  return (
    <Field label="Peso">
      <div className="flex gap-2 items-center">
        <input className={inputCls} type="number" placeholder="—" style={{ width: 80 }}
          value={valor} onChange={e => onChange('peso', e.target.value)} />
        <UnitToggle value={unidad} onChange={u => onChange('unidad', u)} />
        {preview && <span className="text-[11px] text-gray-600 whitespace-nowrap">{preview}</span>}
      </div>
    </Field>
  );
}

/* ── Entrenos registrados con "Iniciar" (se guardan en este dispositivo) ── */
type Entrenos = Record<string, string[]>; // rutina -> fechas YYYY-MM-DD
const LLAVE = 'sebasweb:entrenos';
function leerEntrenos(): Entrenos {
  try { return JSON.parse(localStorage.getItem(LLAVE) ?? '{}'); } catch { return {}; }
}
function lunesDeEstaSemana() {
  const d = new Date();
  d.setDate(d.getDate() - ((d.getDay() + 6) % 7));
  return fechaLocal(d);
}
function textoUltimo(fecha: string | undefined) {
  if (!fecha) return 'Sin registro';
  if (fecha === fechaLocal()) return 'Hoy';
  return new Date(fecha + 'T12:00:00').toLocaleDateString('es', { day: 'numeric', month: 'short' });
}

function Dato({ children }: { children: React.ReactNode }) {
  return <div className="flex items-center gap-2 bg-gray-900/70 border border-gray-800 rounded-xl px-4 py-3.5 text-sm text-gray-400">{children}</div>;
}

export function Gym() {
  const { puedeEditar } = useAuth();
  const canEdit = puedeEditar('gym');
  const [rutinas, setRutinas]         = useState<Rutina[]>([]);
  const [rutinaSelId, setRutinaSelId] = useState<string | null>(null);
  const [dias, setDias]               = useState<DiaRutina[]>([]);
  const [diaSelId, setDiaSelId]       = useState<string | null>(null);
  const [ejercicios, setEjercicios]   = useState<EjercicioRutina[]>([]);
  const [cargando, setCargando]       = useState(true);
  const [todosDias, setTodosDias]     = useState<DiaRutina[]>([]);
  const [entrenos, setEntrenos]       = useState<Entrenos>(leerEntrenos);
  const [showFR, setShowFR] = useState(false);
  const [showFD, setShowFD] = useState(false);
  const [showFE, setShowFE] = useState(false);
  const [formR, setFormR]   = useState(FR);
  const [formD, setFormD]   = useState(FD);
  const [formE, setFormE]   = useState(FE);
  const [guardando, setGuardando] = useState(false);
  const [editId, setEditId]     = useState<string | null>(null);
  const [editData, setEditData] = useState(FE);
  type ConfirmTarget = { kind: 'rutina' | 'dia' | 'ej'; id: string; nombre: string };
  const [confirmDel, setConfirmDel] = useState<ConfirmTarget | null>(null);

  async function cargarRutinas() {
    try {
      const { data } = await supabase.from('rutinas').select('*').order('creado_en');
      const { data: d } = await supabase.from('dias_rutina').select('*').order('orden');
      setTodosDias((d as DiaRutina[]) ?? []);
      setRutinas((data as Rutina[]) ?? []);
    } finally {
      setCargando(false);
    }
  }
  async function cargarDias(rutId: string) {
    const { data } = await supabase.from('dias_rutina').select('*').eq('rutina_id', rutId).order('orden');
    const lista = (data as DiaRutina[]) ?? []; setDias(lista);
    const p = lista[0]?.id ?? null; setDiaSelId(p);
    if (p) cargarEjs(p); else setEjercicios([]);
  }
  async function cargarEjs(diaId: string) {
    const { data } = await supabase.from('ejercicios_rutina').select('*').eq('dia_id', diaId).order('orden');
    setEjercicios((data as EjercicioRutina[]) ?? []);
  }
  useEffect(() => { cargarRutinas(); }, []);

  function selRutina(id: string) {
    if (rutinaSelId === id) { setRutinaSelId(null); setDias([]); setEjercicios([]); return; }
    setRutinaSelId(id); setShowFD(false); setShowFE(false); setEditId(null); cargarDias(id);
  }
  function selDia(id: string) { setDiaSelId(id); setShowFE(false); setEditId(null); cargarEjs(id); }

  async function crearRutina() {
    if (!formR.nombre.trim()) return;
    setGuardando(true);
    const { data, error } = await supabase.from('rutinas')
      .insert({ nombre: formR.nombre.trim(), descripcion: formR.descripcion.trim() || null })
      .select().single();
    setGuardando(false);
    if (!error && data) { setRutinas(p => [...p, data as Rutina]); setFormR(FR); setShowFR(false); }
  }

  async function eliminarRutina(id: string) {
    await supabase.from('rutinas').delete().eq('id', id);
    setRutinas(p => p.filter(r => r.id !== id));
    if (rutinaSelId === id) { setRutinaSelId(null); setDias([]); setEjercicios([]); }
  }

  async function crearDia() {
    if (!formD.nombre.trim() || !rutinaSelId) return;
    setGuardando(true);
    const { data, error } = await supabase.from('dias_rutina')
      .insert({ rutina_id: rutinaSelId, nombre: formD.nombre.trim(), orden: dias.length })
      .select().single();
    setGuardando(false);
    if (!error && data) { const n = data as DiaRutina; setDias(p => [...p, n]); setTodosDias(p => [...p, n]); setFormD(FD); setShowFD(false); selDia(n.id); }
  }

  async function eliminarDia(id: string) {
    await supabase.from('dias_rutina').delete().eq('id', id);
    const nuevos = dias.filter(d => d.id !== id); setDias(nuevos); setTodosDias(p => p.filter(d => d.id !== id));
    if (diaSelId === id) { const p = nuevos[0]?.id ?? null; setDiaSelId(p); if (p) cargarEjs(p); else setEjercicios([]); }
  }

  async function crearEj() {
    if (!formE.nombre.trim() || !diaSelId) return;
    setGuardando(true);
    const { data, error } = await supabase.from('ejercicios_rutina').insert({
      dia_id: diaSelId,
      nombre: formE.nombre.trim(),
      series: parseInt(formE.series) || 3,
      reps: formE.reps.trim() || '10',
      peso_kg: formE.peso ? parseFloat(formE.peso) : null,
      unidad: formE.unidad,
      notas: formE.notas.trim() || null,
      orden: ejercicios.length,
    }).select().single();
    setGuardando(false);
    if (!error && data) { setEjercicios(p => [...p, data as EjercicioRutina]); setFormE(FE); setShowFE(false); }
  }

  async function eliminarEj(id: string) {
    await supabase.from('ejercicios_rutina').delete().eq('id', id);
    setEjercicios(p => p.filter(e => e.id !== id));
  }

  async function confirmarEliminar() {
    if (!confirmDel) return;
    const { kind, id } = confirmDel;
    setConfirmDel(null);
    if (kind === 'rutina') await eliminarRutina(id);
    else if (kind === 'dia') await eliminarDia(id);
    else await eliminarEj(id);
  }

  function iniciarEdit(ej: EjercicioRutina) {
    setEditId(ej.id);
    setEditData({
      nombre: ej.nombre,
      series: String(ej.series),
      reps: ej.reps,
      peso: ej.peso_kg != null ? String(ej.peso_kg) : '',
      unidad: ej.unidad ?? 'kg',
      notas: ej.notas ?? '',
    });
    setShowFE(false);
  }

  async function guardarEdit(id: string) {
    setGuardando(true);
    const { error } = await supabase.from('ejercicios_rutina').update({
      nombre: editData.nombre.trim(),
      series: parseInt(editData.series) || 3,
      reps: editData.reps.trim() || '10',
      peso_kg: editData.peso ? parseFloat(editData.peso) : null,
      unidad: editData.unidad,
      notas: editData.notas.trim() || null,
    }).eq('id', id);
    setGuardando(false);
    if (!error) {
      setEjercicios(p => p.map(e => e.id === id ? {
        ...e,
        nombre: editData.nombre.trim(),
        series: parseInt(editData.series) || 3,
        reps: editData.reps.trim(),
        peso_kg: editData.peso ? parseFloat(editData.peso) : null,
        unidad: editData.unidad,
        notas: editData.notas.trim() || null,
      } : e));
      setEditId(null);
    }
  }

  function iniciar(id: string) {
    const nuevo = { ...entrenos, [id]: [...new Set([...(entrenos[id] ?? []), fechaLocal()])].slice(-60) };
    setEntrenos(nuevo);
    try { localStorage.setItem(LLAVE, JSON.stringify(nuevo)); } catch { /* sin almacenamiento */ }
    if (rutinaSelId !== id) selRutina(id);
  }

  // Activa: la entrenada más recientemente; si ninguna, la primera.
  const ultimoDe = (id: string) => entrenos[id]?.[entrenos[id].length - 1];
  const activa = [...rutinas].sort((a, b) => (ultimoDe(b.id) ?? '').localeCompare(ultimoDe(a.id) ?? ''))[0];
  const ultimo = activa ? ultimoDe(activa.id) : undefined;
  const diasActiva = todosDias.filter(d => d.rutina_id === activa?.id).length;
  const hechos = activa ? (entrenos[activa.id] ?? []).filter(f => f >= lunesDeEstaSemana()).length : 0;
  const progreso = diasActiva > 0 ? Math.min(100, Math.round((hechos / diasActiva) * 100)) : null;
  const resumenActivas = activa ? '1 rutina activa' : 'Sin rutina activa';

  return (
    <div className="max-w-6xl mx-auto px-4 sm:px-6 py-8 w-full page-fade">
      <PageHeader num="04 / GYM" title="Gym" sub="Rutinas de entrenamiento" serif
        junto={activa && <span className="inline-flex items-center gap-1.5 text-xs px-3 py-1 rounded-full bg-gray-800/60 border border-gray-800 text-gray-400"><Check className="w-3.5 h-3.5" /> {resumenActivas}</span>}
        actions={canEdit && <Btn variant="primary" size="sm" onClick={() => setShowFR(f => !f)}>{showFR ? 'Cancelar' : <><Plus className="w-3.5 h-3.5" /> Nueva rutina</>}</Btn>}
      />

      {!cargando && rutinas.length > 0 && (
        <div className="grid grid-cols-1 sm:grid-cols-3 gap-3 mb-6">
          <Dato><Dumbbell className="w-4 h-4 text-emerald-400" /><strong className="text-gray-100">{resumenActivas}</strong></Dato>
          <Dato>Último entreno: <strong className="text-gray-100">{textoUltimo(ultimo)}</strong></Dato>
          <Dato>Progreso semanal: <strong className="text-gray-100">{progreso === null ? '—' : `${progreso}%`}</strong></Dato>
        </div>
      )}

      {showFR && (
        <div className="bg-gray-900/70 backdrop-blur-sm border border-gray-800 rounded-xl p-5 mb-5 flex flex-col gap-4 max-w-sm">
          <Field label="Nombre de la rutina">
            <input className={inputCls} placeholder="Ej. PPL, Full Body..." autoFocus
              value={formR.nombre} onChange={e => setFormR({ ...formR, nombre: e.target.value })} onKeyDown={e => e.key === 'Enter' && crearRutina()} />
          </Field>
          <Field label="Descripción (opcional)">
            <input className={inputCls} value={formR.descripcion} onChange={e => setFormR({ ...formR, descripcion: e.target.value })} />
          </Field>
          <Btn variant="primary" size="sm" onClick={crearRutina} disabled={guardando}>{guardando ? 'Creando...' : 'Crear'}</Btn>
        </div>
      )}

      {cargando && (
        <div className="flex flex-col gap-3">
          {Array.from({ length: 3 }).map((_, i) => (
            <Skeleton key={i} className="border border-gray-800 h-20" />
          ))}
        </div>
      )}
      {!cargando && rutinas.length === 0 && !showFR && <EmptyState message="No hay rutinas. ¡Crea una para empezar!" />}

      <div className={`flex flex-col gap-3 ${cargando ? 'hidden' : ''}`}>
        {rutinas.map(r => {
          const sel = r.id === rutinaSelId;
          const susDias = todosDias.filter(d => d.rutina_id === r.id);
          return (
            <div key={r.id} className={`${sel ? '' : 'card-lift'} bg-gray-900/70 backdrop-blur-sm rounded-xl border overflow-hidden ${sel ? 'border-emerald-900' : 'border-gray-800'}`}>
              {/* Rutina header */}
              <div className={`flex items-center gap-3 px-4 sm:px-5 py-5 cursor-pointer flex-wrap ${r.id === activa?.id ? 'bg-emerald-950/20' : ''}`} onClick={() => selRutina(r.id)}>
                <ChevronDown className={`w-4 h-4 text-gray-500 transition-transform ${sel ? '' : '-rotate-90'}`} />
                <span className="w-10 h-10 rounded-lg bg-emerald-950 border border-emerald-900 flex items-center justify-center text-emerald-400 shrink-0"><Dumbbell className="w-5 h-5" /></span>
                <div className="flex-1 min-w-[180px]">
                  <div className="flex items-center gap-2 flex-wrap">
                    <span className="text-base font-semibold text-gray-100">{r.nombre}</span>
                    {r.id === activa?.id && <span className="text-[11px] px-2.5 py-0.5 rounded-full bg-orange-950/70 border border-orange-900 text-orange-300">Rutina activa</span>}
                  </div>
                  <div className="flex items-center gap-3 flex-wrap mt-1.5 text-xs text-gray-500">
                    {r.descripcion && <span>{r.descripcion}</span>}
                    <span className="flex items-center gap-1.5"><Calendar className="w-3.5 h-3.5" />{susDias.length} {susDias.length === 1 ? 'día' : 'días'} / semana</span>
                    {susDias.length > 0 && <span className="px-2 py-0.5 rounded-md bg-gray-800/60 border border-gray-800">{susDias.map(d => d.nombre).join(' • ')}</span>}
                  </div>
                </div>
                <Btn variant="ghost" size="sm" title="Registra el entreno de hoy" onClick={e => { e.stopPropagation(); iniciar(r.id); }}>
                  <SquarePen className="w-3.5 h-3.5" /> {ultimoDe(r.id) === fechaLocal() ? 'Entreno de hoy' : 'Iniciar'}
                </Btn>
                {canEdit && <Btn variant="danger" size="sm" aria-label="Eliminar rutina" onClick={e => { e.stopPropagation(); setConfirmDel({ kind: 'rutina', id: r.id, nombre: r.nombre }); }}>✕</Btn>}
              </div>

              {sel && (
                <div className="border-t border-gray-800 px-5 py-5 flex flex-col gap-5">
                  {/* Tabs días */}
                  <div className="flex gap-2 flex-wrap items-center">
                    {dias.map(d => (
                      <button key={d.id} onClick={() => selDia(d.id)}
                        className={`text-xs px-3 py-1.5 rounded-full border cursor-pointer transition-all duration-150 font-medium ${d.id === diaSelId ? 'bg-emerald-500 border-emerald-500 text-gray-950' : 'bg-transparent border-gray-700 text-gray-500 hover:border-gray-600 hover:text-gray-300'}`}>
                        {d.nombre}
                      </button>
                    ))}
                    {canEdit && (showFD ? (
                      <div className="flex gap-2 items-center">
                        <input className={inputCls} placeholder="Ej. Lunes, Push..." autoFocus style={{ width: 160 }}
                          value={formD.nombre} onChange={e => setFormD({ nombre: e.target.value })} onKeyDown={e => e.key === 'Enter' && crearDia()} />
                        <Btn variant="primary" size="sm" onClick={crearDia} disabled={guardando}>OK</Btn>
                        <Btn variant="text" size="sm" onClick={() => { setShowFD(false); setFormD(FD); }}>✕</Btn>
                      </div>
                    ) : (
                      <button onClick={() => setShowFD(true)}
                        className="text-xs px-3 py-1.5 rounded-full border border-dashed border-gray-700 text-gray-600 hover:border-gray-600 hover:text-gray-400 cursor-pointer transition-colors">
                        + Día
                      </button>
                    ))}
                  </div>

                  {/* Cabecera día */}
                  {diaSelId && dias.length > 0 && (
                    <div className="flex justify-between items-center">
                      <span className="text-xs font-semibold text-gray-500 uppercase tracking-wider">{dias.find(d => d.id === diaSelId)?.nombre}</span>
                      {canEdit && <Btn variant="danger" size="sm" onClick={() => setConfirmDel({ kind: 'dia', id: diaSelId, nombre: dias.find(d => d.id === diaSelId)?.nombre ?? '' })}>Eliminar día</Btn>}
                    </div>
                  )}

                  {/* Ejercicios */}
                  {diaSelId && (
                    <div className="flex flex-col gap-2">
                      {ejercicios.length === 0 && <p className="text-xs text-gray-600">Sin ejercicios todavía.</p>}
                      {ejercicios.map((ej, idx) => {
                        const unidad = ej.unidad ?? 'kg';
                        const pesoInfo = ej.peso_kg != null ? fmtPeso(ej.peso_kg, unidad) : null;

                        return (
                          <div key={ej.id}>
                            {editId === ej.id ? (
                              <div className="border border-dashed border-emerald-900 bg-emerald-950/20 rounded-xl p-4 flex flex-col gap-3">
                                <Field label="Nombre">
                                  <input className={inputCls} value={editData.nombre} onChange={e => setEditData({ ...editData, nombre: e.target.value })} />
                                </Field>
                                <div className="flex gap-2 flex-wrap items-end">
                                  <Field label="Series">
                                    <input className={inputCls} type="number" style={{ width: 70 }} value={editData.series} onChange={e => setEditData({ ...editData, series: e.target.value })} />
                                  </Field>
                                  <Field label="Reps">
                                    <input className={inputCls} placeholder="10 ó 8-12" style={{ width: 90 }} value={editData.reps} onChange={e => setEditData({ ...editData, reps: e.target.value })} />
                                  </Field>
                                  <CampoPeso valor={editData.peso} unidad={editData.unidad}
                                    onChange={(campo, v) => setEditData(d => ({ ...d, [campo]: campo === 'unidad' ? v as 'kg' | 'lbs' : v }))} />
                                </div>
                                <Field label="Notas (opcional)">
                                  <input className={inputCls} value={editData.notas} onChange={e => setEditData({ ...editData, notas: e.target.value })} />
                                </Field>
                                <div className="flex gap-2">
                                  <Btn variant="primary" size="sm" onClick={() => guardarEdit(ej.id)} disabled={guardando}>{guardando ? '...' : 'Guardar'}</Btn>
                                  <Btn variant="ghost" size="sm" onClick={() => setEditId(null)}>Cancelar</Btn>
                                </div>
                              </div>
                            ) : (
                              <div className="flex items-center gap-3 bg-gray-800 rounded-lg px-4 py-3">
                                <div className="w-6 h-6 rounded-full bg-gray-700 flex items-center justify-center text-[10px] font-bold text-gray-400 shrink-0">{idx + 1}</div>
                                <div className="flex-1 min-w-0">
                                  <div className="text-sm font-semibold text-gray-100">{ej.nombre}</div>
                                  <div className="text-xs text-gray-500 mt-0.5 flex items-center gap-2 flex-wrap">
                                    <span>{ej.series}×{ej.reps}</span>
                                    {pesoInfo && (
                                      <>
                                        <span className="text-emerald-400 font-medium">{pesoInfo.principal}</span>
                                        <span className="text-gray-600">·</span>
                                        <span className="text-gray-500">{pesoInfo.conversion}</span>
                                      </>
                                    )}
                                    {ej.notas && <span className="text-gray-600">· {ej.notas}</span>}
                                  </div>
                                </div>
                                {canEdit && <Btn variant="ghost" size="sm" onClick={() => iniciarEdit(ej)}>Editar</Btn>}
                                {canEdit && <Btn variant="danger" size="sm" onClick={() => setConfirmDel({ kind: 'ej', id: ej.id, nombre: ej.nombre })}>✕</Btn>}
                              </div>
                            )}
                          </div>
                        );
                      })}

                      {canEdit && showFE ? (
                        <div className="border border-dashed border-emerald-900 bg-emerald-950/20 rounded-xl p-4 flex flex-col gap-3 mt-1">
                          <Field label="Nombre del ejercicio">
                            <input className={inputCls} placeholder="Ej. Press banca" autoFocus value={formE.nombre} onChange={e => setFormE({ ...formE, nombre: e.target.value })} />
                          </Field>
                          <div className="flex gap-2 flex-wrap items-end">
                            <Field label="Series">
                              <input className={inputCls} type="number" style={{ width: 70 }} value={formE.series} onChange={e => setFormE({ ...formE, series: e.target.value })} />
                            </Field>
                            <Field label="Reps">
                              <input className={inputCls} placeholder="10 ó 8-12" style={{ width: 90 }} value={formE.reps} onChange={e => setFormE({ ...formE, reps: e.target.value })} />
                            </Field>
                            <CampoPeso valor={formE.peso} unidad={formE.unidad}
                              onChange={(campo, v) => setFormE(f => ({ ...f, [campo]: campo === 'unidad' ? v as 'kg' | 'lbs' : v }))} />
                          </div>
                          <Field label="Notas (opcional)">
                            <input className={inputCls} placeholder="Ej. agarre supino" value={formE.notas} onChange={e => setFormE({ ...formE, notas: e.target.value })} />
                          </Field>
                          <div className="flex gap-2">
                            <Btn variant="primary" size="sm" onClick={crearEj} disabled={guardando}>{guardando ? '...' : 'Agregar'}</Btn>
                            <Btn variant="ghost" size="sm" onClick={() => { setShowFE(false); setFormE(FE); }}>Cancelar</Btn>
                          </div>
                        </div>
                      ) : canEdit ? (
                        <button className="w-full mt-1 py-2.5 text-xs font-medium text-gray-600 border border-dashed border-gray-800 rounded-lg hover:border-gray-700 hover:text-gray-400 transition-colors cursor-pointer"
                          onClick={() => { setShowFE(true); setEditId(null); }}>
                          + Agregar ejercicio
                        </button>
                      ) : null}
                    </div>
                  )}
                  {!diaSelId && dias.length === 0 && <p className="text-xs text-gray-600">Agrega un día para empezar a armar la rutina.</p>}
                </div>
              )}
            </div>
          );
        })}
      </div>

      <ConfirmDialog
        open={!!confirmDel}
        title={confirmDel?.kind === 'rutina' ? `Eliminar rutina "${confirmDel?.nombre}"` : confirmDel?.kind === 'dia' ? `Eliminar día "${confirmDel?.nombre}"` : `Eliminar ejercicio "${confirmDel?.nombre}"`}
        message={confirmDel?.kind === 'rutina' ? 'Se eliminará la rutina junto con todos sus días y ejercicios.' : confirmDel?.kind === 'dia' ? 'Se eliminará el día y todos sus ejercicios.' : 'Se eliminará este ejercicio.'}
        onConfirm={confirmarEliminar}
        onCancel={() => setConfirmDel(null)}
      />
    </div>
  );
}
