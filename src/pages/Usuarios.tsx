import { FormEvent, useEffect, useState } from 'react';
import { Copy, KeyRound, MoreHorizontal, Pencil, Plus, Search, SlidersHorizontal } from 'lucide-react';
import { supabase } from '../supabaseClient';
import { useAuth } from '../context/AuthContext';
import { Perfil, Rol, Modulo, PermisosUsuario, SeccionPermiso, PERMISOS_DEFAULT } from '../types';
import { PageHeader, Btn, Field, Badge, EmptyState, inputCls, selectCls } from '../components/UI';

const SECCIONES: { key: SeccionPermiso; label: string; emoji: string }[] = [
  { key: 'galeria',         label: 'Tableros',        emoji: '🗂️' },
  { key: 'finanzas',        label: 'Finanzas',        emoji: '💰' },
  { key: 'metas',           label: 'Metas',           emoji: '🎯' },
  { key: 'gym',             label: 'Gym',             emoji: '🏋️' },
  { key: 'notas',           label: 'Notas',           emoji: '📝' },
  { key: 'entretenimiento', label: 'Entretenimiento', emoji: '🎬' },
  { key: 'eventos',         label: 'Eventos',         emoji: '🎵' },
  { key: 'inversiones',     label: 'Inversiones',     emoji: '📈' },
];

function Toggle({ value, onChange, disabled = false }: { value: boolean; onChange: (v: boolean) => void; disabled?: boolean }) {
  return (
    <button type="button" onClick={() => !disabled && onChange(!value)}
      className={`relative w-10 h-5 rounded-full transition-colors duration-200 focus:outline-none ${disabled ? 'opacity-30 cursor-not-allowed' : 'cursor-pointer'} ${value && !disabled ? 'bg-emerald-500' : 'bg-gray-700'}`}>
      <span className={`absolute top-0.5 left-0.5 w-4 h-4 bg-white rounded-full shadow transition-transform duration-200 ${value && !disabled ? 'translate-x-5' : 'translate-x-0'}`} />
    </button>
  );
}

function resolverPermisos(p: Perfil): PermisosUsuario {
  const src = p.permisos;
  if (!src) return { ...PERMISOS_DEFAULT, pestanas: { ...PERMISOS_DEFAULT.pestanas }, edicion: { ...PERMISOS_DEFAULT.edicion } };
  return {
    pestanas: { ...PERMISOS_DEFAULT.pestanas, ...src.pestanas },
    edicion:  { ...PERMISOS_DEFAULT.edicion,  ...(src.edicion ?? {}) },
    modulos_todos: src.modulos_todos ?? true,
    modulos_ids:   src.modulos_ids   ?? [],
  };
}

const COLOR_AVATAR = ['bg-rose-950 text-rose-400', 'bg-fuchsia-950 text-fuchsia-400', 'bg-violet-950 text-violet-400', 'bg-sky-950 text-sky-400'];

function accesoDe(u: Perfil) {
  if (u.rol === 'admin') return 'Acceso total';
  const p = resolverPermisos(u);
  const n = SECCIONES.filter(s => p.pestanas[s.key] && p.edicion[s.key]).length;
  return `${n === 0 ? 'Solo lectura' : `Edita ${n} ${n === 1 ? 'sección' : 'secciones'}`} • Visualizador`;
}

export function Usuarios() {
  const [usuarios,      setUsuarios]      = useState<Perfil[]>([]);
  const [modulos,       setModulos]       = useState<Modulo[]>([]);
  const [editandoId,    setEditandoId]    = useState<string | null>(null);
  const [permEdit,      setPermEdit]      = useState<PermisosUsuario>(PERMISOS_DEFAULT);
  const [guardandoPerm, setGuardandoPerm] = useState(false);

  const [mostrarForm, setMostrarForm] = useState(false);
  const [email,    setEmail]    = useState('');
  const [password, setPassword] = useState('');
  const [nombre,   setNombre]   = useState('');
  const [rol,      setRol]      = useState<Rol>('visualizador');
  const [error,    setError]    = useState<string | null>(null);
  const [enviando, setEnviando] = useState(false);
  const { perfil } = useAuth();
  const [busqueda, setBusqueda] = useState('');
  const [filtro,   setFiltro]   = useState<'todos' | Rol>('todos');
  const [menuId,   setMenuId]   = useState<string | null>(null);
  const [nombreEdit, setNombreEdit] = useState<{ id: string; valor: string } | null>(null);
  const [aviso,    setAviso]    = useState<string | null>(null);

  async function guardarNombre() {
    if (!nombreEdit) return;
    const { id, valor } = nombreEdit;
    const nuevo = valor.trim();
    setNombreEdit(null); setAviso(null);
    if (!nuevo) return;
    // .select() detecta cuando RLS no deja actualizar (0 filas sin error)
    const { data, error } = await supabase.from('perfiles').update({ nombre: nuevo }).eq('id', id).select();
    if (error || !data?.length) { setAviso('No se pudo cambiar el nombre.'); return; }
    setUsuarios(prev => prev.map(u => u.id === id ? { ...u, nombre: nuevo } : u));
  }

  async function copiarCorreo(correo: string) {
    setMenuId(null);
    try { await navigator.clipboard.writeText(correo); setAviso('Correo copiado.'); }
    catch { setAviso('No se pudo copiar el correo.'); }
  }

  const texto = busqueda.trim().toLowerCase();
  const visibles = usuarios
    .filter(u => filtro === 'todos' || u.rol === filtro)
    .filter(u => !texto || `${u.nombre ?? ''} ${u.email}`.toLowerCase().includes(texto));

  async function cargar() {
    const [{ data: u }, { data: m }] = await Promise.all([
      supabase.from('perfiles').select('*').order('creado_en'),
      supabase.from('modulos').select('id, nombre').order('nombre'),
    ]);
    setUsuarios((u as Perfil[]) ?? []);
    setModulos((m as Modulo[]) ?? []);
  }
  useEffect(() => { cargar(); }, []);

  async function manejarSubmit(e: FormEvent) {
    e.preventDefault();
    setError(null); setEnviando(true);
    const { error } = await supabase.functions.invoke('crear-usuario', { body: { email, password, nombre, rol } });
    setEnviando(false);
    if (error) { setError('No se pudo crear el usuario'); return; }
    setEmail(''); setPassword(''); setNombre(''); setRol('visualizador');
    setMostrarForm(false); cargar();
  }

  function abrirPermisos(u: Perfil) {
    if (editandoId === u.id) { setEditandoId(null); return; }
    setEditandoId(u.id);
    setPermEdit(resolverPermisos(u));
  }

  async function guardarPermisos(userId: string) {
    setGuardandoPerm(true);
    await supabase.from('perfiles').update({ permisos: permEdit }).eq('id', userId);
    setGuardandoPerm(false);
    setUsuarios(prev => prev.map(u => u.id === userId ? { ...u, permisos: permEdit } : u));
    setEditandoId(null);
  }

  function setPestana(key: SeccionPermiso, val: boolean) {
    setPermEdit(p => ({
      ...p,
      pestanas: { ...p.pestanas, [key]: val },
      // si apaga la pestaña, apaga también la edición
      edicion: val ? p.edicion : { ...p.edicion, [key]: false },
    }));
  }

  function setEdicion(key: SeccionPermiso, val: boolean) {
    setPermEdit(p => ({ ...p, edicion: { ...p.edicion, [key]: val } }));
  }

  function setTodaEdicion(val: boolean) {
    setPermEdit(p => {
      const nueva = { ...p.edicion } as Record<SeccionPermiso, boolean>;
      SECCIONES.forEach(s => { if (p.pestanas[s.key]) nueva[s.key] = val; });
      return { ...p, edicion: nueva };
    });
  }

  function toggleModulo(id: string) {
    setPermEdit(p => {
      const ids = p.modulos_ids.includes(id) ? p.modulos_ids.filter(x => x !== id) : [...p.modulos_ids, id];
      return { ...p, modulos_ids: ids };
    });
  }

  /* ── Derived ── */
  const todasEditables = SECCIONES.every(s => !permEdit.pestanas[s.key] || permEdit.edicion[s.key]);
  const algunaEditable  = SECCIONES.some(s => permEdit.pestanas[s.key] && permEdit.edicion[s.key]);

  return (
    <div className="max-w-5xl mx-auto px-4 sm:px-6 py-8 w-full page-fade">
      <PageHeader num="08 / USUARIOS" title="Usuarios" sub="Gestión de accesos y permisos"
        junto={<span className="text-xs px-3 py-1 rounded-full bg-gray-800/60 border border-gray-800 text-gray-400">{usuarios.length} {usuarios.length === 1 ? 'usuario' : 'usuarios'}</span>}
        actions={
          <Btn variant="primary" size="sm" onClick={() => setMostrarForm(f => !f)}>
            {mostrarForm ? 'Cancelar' : <><Plus className="w-3.5 h-3.5" /> Nuevo usuario</>}
          </Btn>
        }
      />

      {mostrarForm && (
        <div className="bg-gray-900/70 backdrop-blur-sm border border-gray-800 rounded-xl p-6 mb-6 max-w-md">
          <form onSubmit={manejarSubmit} className="flex flex-col gap-4">
            <Field label="Nombre">
              <input className={inputCls} value={nombre} onChange={e => setNombre(e.target.value)} />
            </Field>
            <Field label="Correo">
              <input className={inputCls} type="email" value={email} onChange={e => setEmail(e.target.value)} required />
            </Field>
            <Field label="Contraseña temporal">
              <input className={inputCls} type="password" value={password} onChange={e => setPassword(e.target.value)} required minLength={6} />
            </Field>
            <Field label="Rol">
              <select className={selectCls} value={rol} onChange={e => setRol(e.target.value as Rol)}>
                <option value="visualizador">Visualizador</option>
                <option value="admin">Administrador</option>
              </select>
            </Field>
            {error && <p className="text-xs text-rose-400">{error}</p>}
            <Btn variant="primary" type="submit" disabled={enviando}>
              {enviando ? 'Creando...' : 'Crear usuario'}
            </Btn>
          </form>
        </div>
      )}

      {aviso && <p className="mb-4 text-xs text-amber-400" role="status">{aviso}</p>}

      <div className="flex items-center gap-3 flex-wrap mb-6">
        <label className="flex items-center gap-2 w-full sm:w-60 bg-gray-900/70 border border-gray-800 rounded-lg px-3 py-2 focus-within:border-emerald-800">
          <Search className="w-4 h-4 text-gray-500" />
          <input className="bg-transparent outline-none text-sm text-gray-100 placeholder-gray-500 w-full" placeholder="Buscar usuarios..." aria-label="Buscar usuarios"
            value={busqueda} onChange={e => setBusqueda(e.target.value)} />
        </label>
        {([['todos', `Todos (${usuarios.length})`], ['admin', 'Administradores'], ['visualizador', 'Visualizadores']] as const).map(([k, label]) => (
          <button key={k} onClick={() => setFiltro(k)}
            className={`text-xs px-3.5 py-2 rounded-full border cursor-pointer transition-colors ${filtro === k ? 'bg-gray-800 border-gray-700 text-gray-50' : 'bg-gray-900/60 border-gray-800 text-gray-400 hover:text-gray-100'}`}>
            {label}
          </button>
        ))}
      </div>

      {visibles.length === 0 ? (
        <EmptyState message={usuarios.length === 0 ? 'No hay usuarios registrados.' : 'Ningún usuario coincide.'} />
      ) : (
        <div className="flex flex-col gap-3">
          {visibles.map((u, i) => {
            const esAdmin = u.rol === 'admin';
            const abierto = editandoId === u.id;

            return (
              <div key={u.id} className={`relative bg-gray-900/70 backdrop-blur-sm border rounded-2xl ${menuId === u.id ? 'z-20' : ''} ${abierto ? 'border-emerald-900' : 'border-gray-800'}`}>
                {/* Fila principal */}
                <div className="flex items-center gap-4 px-4 sm:px-5 py-5 flex-wrap">
                  <div className="relative shrink-0">
                    <div className={`w-14 h-14 rounded-full flex items-center justify-center text-xl font-bold ${COLOR_AVATAR[i % COLOR_AVATAR.length]} ${u.id === perfil?.id ? 'ring-2 ring-emerald-600 ring-offset-4 ring-offset-gray-900' : ''}`}>
                      {(u.nombre ?? u.email).charAt(0).toUpperCase()}
                    </div>
                    {u.id === perfil?.id && <span title="Tu sesión" className="absolute bottom-0 right-0 w-3.5 h-3.5 rounded-full bg-sage-400 border-2 border-gray-900" />}
                  </div>
                  <div className="flex-1 min-w-[180px]">
                    <div className="flex items-center gap-2 flex-wrap">
                      {nombreEdit?.id === u.id ? (
                        <input autoFocus aria-label="Nombre" className="bg-gray-800 border border-emerald-800 rounded-md px-2 py-0.5 text-sm text-gray-100 outline-none"
                          value={nombreEdit.valor} onChange={e => setNombreEdit({ id: u.id, valor: e.target.value })}
                          onBlur={guardarNombre} onKeyDown={e => { if (e.key === 'Enter') guardarNombre(); if (e.key === 'Escape') setNombreEdit(null); }} />
                      ) : (
                        <span className="text-base font-semibold text-gray-100">{u.nombre ?? '—'}</span>
                      )}
                      <Badge variant={esAdmin ? 'success' : 'warning'}>{u.rol}</Badge>
                    </div>
                    <p className="text-sm text-gray-500 truncate">{u.email}</p>
                    <p className="flex items-center gap-2 text-xs text-gray-500 mt-1.5"><KeyRound className="w-3.5 h-3.5" />{accesoDe(u)}</p>
                  </div>
                  {esAdmin ? (
                    <Btn variant="ghost" size="sm" onClick={() => setNombreEdit({ id: u.id, valor: u.nombre ?? '' })}><Pencil className="w-3.5 h-3.5" /> Gestionar</Btn>
                  ) : (
                    <Btn variant="ghost" size="sm" onClick={() => abrirPermisos(u)}><SlidersHorizontal className="w-3.5 h-3.5" /> {abierto ? 'Cerrar' : 'Permisos'}</Btn>
                  )}
                  <button aria-label="Más opciones" onClick={() => setMenuId(menuId === u.id ? null : u.id)}
                    className="p-1.5 rounded-md text-gray-500 hover:text-gray-100 hover:bg-gray-800 cursor-pointer"><MoreHorizontal className="w-4 h-4" /></button>
                  {menuId === u.id && (
                    <div className="absolute right-4 top-16 z-10 glass-strong rounded-lg py-1 w-40 shadow-2xl">
                      <button className="w-full flex items-center gap-2 px-3 py-1.5 text-xs text-gray-300 hover:bg-gray-800/60 cursor-pointer"
                        onClick={() => { setMenuId(null); setNombreEdit({ id: u.id, valor: u.nombre ?? '' }); }}><Pencil className="w-3.5 h-3.5" /> Cambiar nombre</button>
                      <button className="w-full flex items-center gap-2 px-3 py-1.5 text-xs text-gray-300 hover:bg-gray-800/60 cursor-pointer"
                        onClick={() => copiarCorreo(u.email)}><Copy className="w-3.5 h-3.5" /> Copiar correo</button>
                    </div>
                  )}
                </div>

                {/* Panel de permisos */}
                {abierto && !esAdmin && (
                  <div className="border-t border-gray-800 px-4 py-4 flex flex-col gap-5">

                    {/* Tabla de secciones */}
                    <div>
                      {/* Encabezado + master toggle edición */}
                      <div className="flex items-center justify-between mb-3">
                        <p className="text-[10px] font-semibold tracking-widest uppercase text-gray-500">Secciones</p>
                        <div className="flex items-center gap-2">
                          <span className="text-[11px] text-gray-500">Edición global</span>
                          <Toggle
                            value={todasEditables && algunaEditable}
                            onChange={setTodaEdicion}
                          />
                        </div>
                      </div>

                      {/* Cabecera columnas */}
                      <div className="grid grid-cols-[1fr_56px_56px] text-[10px] font-semibold tracking-widest uppercase text-gray-600 px-3 mb-1">
                        <span>Sección</span>
                        <span className="text-center">Ver</span>
                        <span className="text-center">Editar</span>
                      </div>

                      {/* Filas */}
                      <div className="flex flex-col gap-1.5">
                        {SECCIONES.map(s => {
                          const verOn   = permEdit.pestanas[s.key];
                          const editOn  = permEdit.edicion[s.key];
                          return (
                            <div key={s.key} className={`grid grid-cols-[1fr_56px_56px] items-center rounded-lg px-3 py-2.5 transition-colors ${verOn ? 'bg-gray-800/80' : 'bg-gray-900/40'}`}>
                              <span className={`text-xs flex items-center gap-1.5 ${verOn ? 'text-gray-200' : 'text-gray-600'}`}>
                                <span>{s.emoji}</span>{s.label}
                              </span>
                              <div className="flex justify-center">
                                <Toggle value={verOn} onChange={v => setPestana(s.key, v)} />
                              </div>
                              <div className="flex justify-center">
                                <Toggle value={editOn} onChange={v => setEdicion(s.key, v)} disabled={!verOn} />
                              </div>
                            </div>
                          );
                        })}
                      </div>

                      {/* Leyenda */}
                      <p className="text-[10px] text-gray-600 mt-2 px-1">
                        "Editar" deshabilitado cuando la sección no está visible.
                      </p>
                    </div>

                    {/* Tableros accesibles */}
                    {permEdit.pestanas.galeria && (
                      <div>
                        <div className="flex items-center justify-between mb-3">
                          <p className="text-[10px] font-semibold tracking-widest uppercase text-gray-500">Tableros accesibles</p>
                          <div className="flex items-center gap-2">
                            <span className="text-[11px] text-gray-500">Todos</span>
                            <Toggle value={permEdit.modulos_todos} onChange={v => setPermEdit(p => ({ ...p, modulos_todos: v }))} />
                          </div>
                        </div>
                        {!permEdit.modulos_todos && (
                          <div className="flex flex-wrap gap-2">
                            {modulos.length === 0 && <p className="text-xs text-gray-600">Sin tableros creados.</p>}
                            {modulos.map(m => {
                              const sel = permEdit.modulos_ids.includes(m.id);
                              return (
                                <button key={m.id} type="button" onClick={() => toggleModulo(m.id)}
                                  className={`text-xs px-3 py-1.5 rounded-full border cursor-pointer transition-all ${sel ? 'bg-emerald-950 border-emerald-700 text-emerald-400' : 'bg-gray-800 border-gray-700 text-gray-500 hover:border-gray-600 hover:text-gray-300'}`}>
                                  {m.nombre}
                                </button>
                              );
                            })}
                          </div>
                        )}
                        {!permEdit.modulos_todos && permEdit.modulos_ids.length === 0 && (
                          <p className="text-xs text-amber-500 mt-1">⚠ Sin tableros seleccionados → no verá ninguno.</p>
                        )}
                      </div>
                    )}

                    <div className="flex gap-2 pt-1 border-t border-gray-800">
                      <Btn variant="primary" size="sm" onClick={() => guardarPermisos(u.id)} disabled={guardandoPerm}>
                        {guardandoPerm ? 'Guardando...' : 'Guardar permisos'}
                      </Btn>
                      <Btn variant="ghost" size="sm" onClick={() => setEditandoId(null)}>Cancelar</Btn>
                    </div>
                  </div>
                )}
              </div>
            );
          })}
        </div>
      )}
    </div>
  );
}
