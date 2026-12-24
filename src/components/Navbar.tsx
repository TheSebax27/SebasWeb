import { useState, useRef, useEffect } from 'react';
import { NavLink, useNavigate, useLocation } from 'react-router-dom';
import { useAuth } from '../context/AuthContext';
import { supabase } from '../supabaseClient';
import { Icon, SparkleSeal, Wordmark } from './UI';
import { PermisosUsuario } from '../types';
import { Menu, X } from 'lucide-react';

interface LinkDef {
  to: string;
  label: string;
  seccion?: keyof PermisosUsuario['pestanas'];
  soloAdmin?: boolean;
}

const LINKS: LinkDef[] = [
  { to: '/tableros',        label: 'Tableros',        seccion: 'galeria' },
  { to: '/finanzas',        label: 'Finanzas',        seccion: 'finanzas' },
  { to: '/metas',           label: 'Metas',           seccion: 'metas' },
  { to: '/gym',             label: 'Gym',             seccion: 'gym' },
  { to: '/notas',           label: 'Notas',           seccion: 'notas' },
  { to: '/entretenimiento', label: 'Entretenimiento', seccion: 'entretenimiento' },
  { to: '/eventos',         label: 'Eventos',         seccion: 'eventos' },
  { to: '/usuarios',        label: 'Usuarios',        soloAdmin: true },
];

export default function Navbar() {
  const { perfil, tieneAcceso } = useAuth();
  const navigate = useNavigate();
  const location = useLocation();
  const [menuOpen,   setMenuOpen]   = useState(false);
  const [userOpen,   setUserOpen]   = useState(false);
  const userRef = useRef<HTMLDivElement>(null);

  async function logout() {
    await supabase.auth.signOut();
    navigate('/login');
  }

  const iniciales = (perfil?.nombre ?? perfil?.email ?? '?').trim().charAt(0).toUpperCase();
  const esAdmin   = perfil?.rol === 'admin';

  const linksVisibles = LINKS.filter(l => {
    if (l.soloAdmin) return esAdmin;
    if (esAdmin) return true;
    if (l.seccion) return tieneAcceso(l.seccion);
    return true;
  });

  // Cierra el menú móvil al navegar
  useEffect(() => { setMenuOpen(false); }, [location.pathname]);

  // Cierra el dropdown de usuario al hacer clic fuera
  useEffect(() => {
    if (!userOpen) return;
    function handler(e: MouseEvent) {
      if (userRef.current && !userRef.current.contains(e.target as Node)) {
        setUserOpen(false);
      }
    }
    document.addEventListener('mousedown', handler);
    return () => document.removeEventListener('mousedown', handler);
  }, [userOpen]);

  function linkCls(isActive: boolean) {
    return `relative flex items-center px-3 py-1.5 rounded-lg text-[12px] font-medium tracking-wide whitespace-nowrap transition-all duration-150 ${
      isActive
        ? 'bg-emerald-950/60 text-emerald-300 ring-1 ring-emerald-900/60'
        : 'text-gray-500 hover:text-gray-200 hover:bg-gray-800/50'
    }`;
  }

  return (
    <>
      <nav className="sticky top-0 z-50 glass-strong border-b border-gray-800/80">
        <div className="max-w-6xl mx-auto flex items-center gap-1 h-14 px-4 sm:px-6">

          {/* Logo */}
          <NavLink to="/" className="flex items-center gap-2.5 mr-4 shrink-0">
            <SparkleSeal size="sm" />
            <Wordmark size="sm" />
          </NavLink>

          <div className="hidden md:block w-px h-5 bg-gray-800 mr-2 shrink-0" />

          {/* Links desktop */}
          <div className="hidden md:flex items-center gap-0.5 flex-1 overflow-x-auto scrollbar-none">
            {linksVisibles.map(l => (
              <NavLink key={l.to} to={l.to} end={l.to === '/'}
                className={({ isActive }) => linkCls(isActive)}
              >
                {l.label}
              </NavLink>
            ))}
          </div>

          <div className="flex-1 md:hidden" />

          {/* Avatar + dropdown */}
          <div ref={userRef} className="relative shrink-0">
            <button
              onClick={() => setUserOpen(o => !o)}
              className="flex items-center gap-2 px-2 py-1.5 rounded-lg hover:bg-gray-800/60 transition-colors duration-150 cursor-pointer"
            >
              <div className="w-7 h-7 rounded-full bg-emerald-950 border border-emerald-800 flex items-center justify-center text-[11px] font-semibold text-emerald-400 shrink-0">
                {iniciales}
              </div>
              <span className="hidden sm:block text-xs text-gray-400 max-w-[120px] truncate">
                {perfil?.nombre ?? perfil?.email}
              </span>
              <svg className={`hidden sm:block w-3 h-3 text-gray-600 transition-transform duration-150 ${userOpen ? 'rotate-180' : ''}`} viewBox="0 0 12 12" fill="none">
                <path d="M2 4l4 4 4-4" stroke="currentColor" strokeWidth="1.5" strokeLinecap="round" strokeLinejoin="round"/>
              </svg>
            </button>

            {userOpen && (
              <div className="absolute right-0 top-full mt-1.5 w-52 glass-strong border border-gray-800 rounded-xl shadow-2xl py-1.5 overflow-hidden page-fade origin-top-right">
                <div className="px-3 py-2 border-b border-gray-800/60">
                  <p className="text-xs font-semibold text-gray-200 truncate">{perfil?.nombre ?? '—'}</p>
                  <p className="text-[10px] text-gray-500 truncate mt-0.5">{perfil?.email}</p>
                  {esAdmin && (
                    <span className="mt-1.5 inline-flex items-center gap-1 text-[9px] font-semibold tracking-wider uppercase px-1.5 py-0.5 rounded-md bg-emerald-950 text-emerald-400 border border-emerald-900">
                      Admin
                    </span>
                  )}
                </div>
                <button
                  onClick={() => { setUserOpen(false); logout(); }}
                  className="w-full flex items-center gap-2.5 px-3 py-2 text-xs text-gray-400 hover:text-rose-400 hover:bg-rose-950/30 transition-colors duration-150 cursor-pointer"
                >
                  <Icon.LogOut className="w-3.5 h-3.5" />
                  Cerrar sesión
                </button>
              </div>
            )}
          </div>

          {/* Hamburguesa mobile */}
          <button
            onClick={() => setMenuOpen(o => !o)}
            className="md:hidden ml-2 flex items-center justify-center w-8 h-8 rounded-lg text-gray-500 hover:text-gray-200 hover:bg-gray-800/60 transition-colors duration-150 cursor-pointer shrink-0"
          >
            {menuOpen ? <X className="w-4 h-4" /> : <Menu className="w-4 h-4" />}
          </button>
        </div>

        {/* Menú mobile desplegable */}
        {menuOpen && (
          <div className="md:hidden border-t border-gray-800/80 px-4 py-3 flex flex-col gap-1 page-fade">
            {linksVisibles.map(l => (
              <NavLink key={l.to} to={l.to} end={l.to === '/'}
                className={({ isActive }) =>
                  `flex items-center px-3 py-2.5 rounded-lg text-sm font-medium transition-all duration-150 ${
                    isActive
                      ? 'bg-emerald-950/60 text-emerald-300 ring-1 ring-emerald-900/60'
                      : 'text-gray-400 hover:text-gray-200 hover:bg-gray-800/50'
                  }`
                }
              >
                {l.label}
              </NavLink>
            ))}
          </div>
        )}
      </nav>
    </>
  );
}
