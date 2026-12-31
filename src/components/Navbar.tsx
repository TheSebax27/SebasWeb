import { useState, useRef, useEffect } from 'react';
import { Link, NavLink, useNavigate, useLocation } from 'react-router-dom';
import { useAuth } from '../context/AuthContext';
import { useAlCambiar } from '../lib/cambios';
import { supabase } from '../supabaseClient';
import { fechaLocal } from '../lib/utils';
import { Icon, Logo } from './UI';
import { PermisosUsuario } from '../types';
import { useAlertas } from '../lib/alertas';
import { TEMAS, aplicarTema, temaGuardado, type Tema } from '../lib/temas';
import { Bell, ChevronDown, Clapperboard, CircleDollarSign, Dumbbell, Folder, LineChart, Menu, Music, Settings, SquarePen, Target, Users, X, type LucideIcon } from 'lucide-react';

interface LinkDef {
  to: string;
  label: string;
  seccion?: keyof PermisosUsuario['pestanas'];
  soloAdmin?: boolean;
  icono?: LucideIcon;
}

const LINKS: LinkDef[] = [
  { to: '/tableros',        label: 'Tableros',        seccion: 'galeria', icono: Folder },
  { to: '/finanzas',        label: 'Finanzas',        seccion: 'finanzas', icono: CircleDollarSign },
  { to: '/inversiones',     label: 'Inversiones',     seccion: 'inversiones', icono: LineChart },
  { to: '/metas',           label: 'Metas',           seccion: 'metas', icono: Target },
  { to: '/gym',             label: 'Gym',             seccion: 'gym', icono: Dumbbell },
  { to: '/notas',           label: 'Notas',           seccion: 'notas', icono: SquarePen },
  { to: '/entretenimiento', label: 'Entretenimiento', seccion: 'entretenimiento', icono: Clapperboard },
  { to: '/eventos',         label: 'Eventos',         seccion: 'eventos', icono: Music },
  { to: '/usuarios',        label: 'Usuarios',        soloAdmin: true, icono: Users },
];

interface Aviso { id: string; titulo: string; fecha_limite: string }

/** Metas sin completar que vencen en 7 días o ya vencieron. */
function useMetasPorVencer(activo: boolean) {
  const [avisos, setAvisos] = useState<Aviso[]>([]);
  const { pathname } = useLocation();

  async function cargar() {
    if (!activo) { setAvisos([]); return; }
    const limite = new Date();
    limite.setDate(limite.getDate() + 7);
    const { data } = await supabase.from('metas').select('id, titulo, fecha_limite')
      .eq('completada', false).lte('fecha_limite', fechaLocal(limite)).order('fecha_limite');
    setAvisos((data as Aviso[]) ?? []);
  }
  useEffect(() => { cargar(); }, [activo, pathname]);
  useAlCambiar('metas', cargar);

  return avisos;
}

/** Cuotas de créditos activos que vencen en 7 días o ya vencieron. */
function usePagosPorVencer(activo: boolean) {
  const [pagos, setPagos] = useState<Aviso[]>([]);
  const { pathname } = useLocation();

  useEffect(() => {
    if (!activo) { setPagos([]); return; }
    let vigente = true;
    const limite = new Date();
    limite.setDate(limite.getDate() + 7);
    supabase.from('creditos').select('id, nombre, fecha_proximo_pago')
      .eq('estado', 'activo').lte('fecha_proximo_pago', fechaLocal(limite)).order('fecha_proximo_pago')
      .then(({ data }) => {
        if (vigente) setPagos((data ?? []).map(c => ({ id: c.id, titulo: c.nombre, fecha_limite: c.fecha_proximo_pago })));
      });
    return () => { vigente = false; };
  }, [activo, pathname]);

  return pagos;
}

const panelCls = 'absolute right-0 top-full mt-2 glass-strong border border-gray-800 rounded-xl shadow-2xl py-1.5 overflow-hidden page-fade';
const botonCls = 'relative flex items-center justify-center w-9 h-9 rounded-lg text-gray-400 hover:text-gray-100 hover:bg-gray-800/60 transition-colors cursor-pointer shrink-0';

export default function Navbar() {
  const { perfil, tieneAcceso } = useAuth();
  const navigate = useNavigate();
  const { pathname } = useLocation();
  const [abierto, setAbierto] = useState<'menu' | 'usuario' | 'avisos' | null>(null);
  const navRef = useRef<HTMLElement>(null);
  const avisos = useMetasPorVencer(!!perfil && tieneAcceso('metas'));
  const pagos = usePagosPorVencer(!!perfil && tieneAcceso('finanzas'));
  const alertas = useAlertas(perfil && tieneAcceso('inversiones') ? perfil.id : '').filter(a => a.disparada && !a.vista);
  const urgentes = avisos.length + pagos.length + alertas.length;
  const [tema, setTema] = useState<Tema>(temaGuardado);

  async function logout() {
    await supabase.auth.signOut();
    navigate('/login');
  }

  const nombre    = perfil?.nombre ?? perfil?.email ?? '';
  const iniciales = (nombre || '?').trim().charAt(0).toUpperCase();
  const esAdmin   = perfil?.rol === 'admin';

  const linksVisibles = LINKS.filter(l => {
    if (l.soloAdmin) return esAdmin;
    if (esAdmin) return true;
    return l.seccion ? tieneAcceso(l.seccion) : true;
  });

  // Cierra los desplegables al navegar o al hacer clic fuera
  useEffect(() => { setAbierto(null); }, [pathname]);
  useEffect(() => {
    if (!abierto) return;
    function fuera(e: MouseEvent) {
      if (navRef.current && !navRef.current.contains(e.target as Node)) setAbierto(null);
    }
    document.addEventListener('mousedown', fuera);
    return () => document.removeEventListener('mousedown', fuera);
  }, [abierto]);

  const alternar = (cual: 'menu' | 'usuario' | 'avisos') => setAbierto(a => (a === cual ? null : cual));
  const punto = (to: string) => to === '/metas' && avisos.length > 0;

  return (
    <header className="sticky top-0 z-50 glass-strong !border-0 !border-b !border-gray-800">
      <nav ref={navRef} className="max-w-7xl mx-auto">
        <div className="flex items-center gap-2 min-h-16 py-2 px-3 sm:px-4">

          <Link to="/" className="flex items-center gap-2.5 shrink-0" title={urgentes ? `Sentido arácnido: ${urgentes} por revisar` : undefined}>
            <span className={`relative flex ${urgentes ? 'sentido' : ''}`}>
              <Logo className="w-9 h-9" />
              {urgentes > 0 && (
                <svg aria-hidden viewBox="0 0 48 48" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round"
                  className="sentido-ondas absolute -inset-1.5 w-12 h-12 pointer-events-none">
                  <path d="M9 9 6 7M7 17l-4 1-1-3M10 3 9 1M39 9l3-2M41 17l4 1 1-3M38 3l1-2" />
                </svg>
              )}
            </span>
            <span className="font-brand text-lg font-semibold tracking-tight text-gray-50">Sebas<span className="text-emerald-400">Web</span></span>
          </Link>

          <div className="hidden lg:block w-px h-6 bg-gray-800 mx-1 shrink-0" />

          {/* Links desktop: si no caben pasan a otra línea, nunca se cortan */}
          <div className="hidden lg:flex flex-1 min-w-0 justify-center">
            <div className="flex flex-wrap items-center justify-center gap-x-0.5 gap-y-2 py-1">
              {linksVisibles.map(l => (
                <NavLink key={l.to} to={l.to}
                  className={({ isActive }) => `relative flex items-center gap-1.5 px-2.5 py-1.5 rounded-lg text-xs font-medium whitespace-nowrap transition-colors ${
                    isActive ? (l.to === '/entretenimiento' ? 'bg-violet-600 text-white' : 'bg-emerald-950/70 text-emerald-300 ring-1 ring-emerald-900') : 'text-gray-400 hover:text-gray-100'}`}>
                  {({ isActive }) => (<>
                    {isActive && l.icono && <l.icono className="w-3.5 h-3.5" />}
                    {punto(l.to) && !isActive && <span className="w-1.5 h-1.5 rounded-full bg-emerald-400" />}
                    {l.label}
                    {isActive && <span className={`absolute -bottom-1 left-1/2 -translate-x-1/2 w-1 h-1 rounded-full ${l.to === '/entretenimiento' ? 'bg-violet-400' : 'bg-emerald-400'}`} />}
                  </>)}
                </NavLink>
              ))}
            </div>
          </div>

          <div className="flex-1 lg:hidden" />

          {/* Usuario */}
          <div className="relative shrink-0">
            <button onClick={() => alternar('usuario')} aria-label="Cuenta"
              className="flex items-center gap-2 p-1 sm:pr-2.5 rounded-xl hover:bg-gray-800/60 transition-colors cursor-pointer">
              <span className="relative w-8 h-8 rounded-full bg-emerald-950 border border-emerald-700 flex items-center justify-center text-xs font-bold text-gray-50">
                {iniciales}
              </span>
              <span className="hidden sm:block lg:hidden xl:block text-[11px] text-gray-200 truncate max-w-[180px]">{perfil?.email}</span>
              <ChevronDown className={`hidden sm:block w-3 h-3 text-gray-500 transition-transform ${abierto === 'usuario' ? 'rotate-180' : ''}`} />
            </button>

            {abierto === 'usuario' && (
              <div className={`${panelCls} w-60`}>
                <div className="px-3 py-2 border-b border-gray-800/60">
                  <p className="text-xs font-semibold text-gray-200 truncate">{perfil?.nombre ?? '—'}</p>
                  <p className="text-[10px] text-gray-500 truncate mt-0.5">{perfil?.email}</p>
                  {esAdmin && <span className="mt-1.5 inline-block text-[9px] font-semibold tracking-wider uppercase px-1.5 py-0.5 rounded-md bg-emerald-950 text-emerald-400 border border-emerald-900">Admin</span>}
                </div>
                <div className="px-3 py-2 border-b border-gray-800/60">
                  <p className="text-[10px] font-semibold tracking-wider uppercase text-gray-500 mb-2">Traje</p>
                  <div className="flex gap-2">
                    {TEMAS.map(t => (
                      <button key={t.id} type="button" title={t.nombre} aria-label={`Tema ${t.nombre}`} aria-pressed={tema === t.id}
                        onClick={() => { aplicarTema(t.id); setTema(t.id); }}
                        style={{ background: `linear-gradient(135deg, ${t.colores[0]} 50%, ${t.colores[1]} 50%)` }}
                        className={`w-7 h-7 rounded-full border-2 cursor-pointer ${tema === t.id ? 'border-gray-50' : 'border-gray-700'}`} />
                    ))}
                  </div>
                  <p className="mt-1.5 text-[10px] text-gray-500">{TEMAS.find(t => t.id === tema)?.nombre}</p>
                </div>
                <button onClick={logout}
                  className="w-full flex items-center gap-2.5 px-3 py-2 text-xs text-gray-400 hover:text-rose-400 hover:bg-rose-950/30 transition-colors cursor-pointer">
                  <Icon.LogOut className="w-3.5 h-3.5" />
                  Cerrar sesión
                </button>
              </div>
            )}
          </div>

          {/* Avisos */}
          {perfil && (tieneAcceso('metas') || tieneAcceso('finanzas') || tieneAcceso('inversiones')) && (
            <div className="relative shrink-0">
              <button onClick={() => alternar('avisos')} className={botonCls} aria-label={`Avisos (${urgentes})`}>
                <Bell className="w-4 h-4" />
                {urgentes > 0 && <span className="absolute top-2 right-2 w-2 h-2 rounded-full bg-emerald-500" />}
              </button>
              {abierto === 'avisos' && (
                <div className={`${panelCls} w-64`}>
                  <p className="px-3 py-2 text-[10px] font-semibold tracking-wider uppercase text-gray-500 border-b border-gray-800/60">Por revisar</p>
                  {urgentes === 0 && <p className="px-3 py-3 text-xs text-gray-500">Todo tranquilo por ahora.</p>}
                  {alertas.map(a => (
                    <Link key={a.id} to="/inversiones" onClick={() => setAbierto(null)} className="block px-3 py-2 hover:bg-gray-800/50">
                      <span className="block text-xs text-gray-200">Alerta: 1 {a.activo} llegó a {a.precio.toLocaleString('es-CO')} {a.moneda}</span>
                      <span className="block text-[10px] text-amber-400">Para {a.tipo}</span>
                    </Link>
                  ))}
                  {[...pagos.map(p => ({ ...p, a: '/finanzas', que: 'Cuota' })), ...avisos.map(m => ({ ...m, a: '/metas', que: 'Meta' }))].map(a => (
                    <Link key={a.id} to={a.a} onClick={() => setAbierto(null)} className="block px-3 py-2 hover:bg-gray-800/50">
                      <span className="block text-xs text-gray-200 truncate">{a.titulo}</span>
                      <span className={`block text-[10px] ${a.fecha_limite < fechaLocal() ? 'text-rose-400' : 'text-amber-400'}`}>
                        {a.que} · {a.fecha_limite < fechaLocal() ? 'venció' : 'vence'} el {new Date(a.fecha_limite + 'T12:00:00').toLocaleDateString('es', { day: 'numeric', month: 'short' })}
                      </span>
                    </Link>
                  ))}
                </div>
              )}
            </div>
          )}

          {esAdmin && (
            <Link to="/usuarios" className={`${botonCls} hidden sm:flex`} aria-label="Usuarios y permisos">
              <Settings className="w-4 h-4" />
            </Link>
          )}

          <button onClick={() => alternar('menu')} className={`${botonCls} lg:hidden`} aria-label="Menú">
            {abierto === 'menu' ? <X className="w-4 h-4" /> : <Menu className="w-4 h-4" />}
          </button>
        </div>

        {abierto === 'menu' && (
          <div className="lg:hidden border-t border-gray-800 px-3 py-3 flex flex-col gap-1 page-fade max-h-[70vh] overflow-y-auto">
            {linksVisibles.map(l => (
              <NavLink key={l.to} to={l.to}
                className={({ isActive }) => `flex items-center px-3 py-2.5 rounded-lg text-sm font-medium ${
                  isActive ? 'bg-gray-700/80 text-gray-50' : 'text-gray-400 hover:text-gray-100 hover:bg-gray-800/50'}`}>
                {l.label}
              </NavLink>
            ))}
          </div>
        )}
      </nav>
    </header>
  );
}
