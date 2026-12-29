import { FormEvent, useState } from 'react';
import { Navigate, useLocation } from 'react-router-dom';
import { supabase, setRecordarSesion } from '../supabaseClient';
import { useAuth } from '../context/AuthContext';
import { ChevronDown } from 'lucide-react';
import { Icon } from '../components/UI';
import fondo from '../assets/login-fondo.jpg';
import fondoMovil from '../assets/login-fondo-movil.jpg';
import portada from '../assets/login-portada.jpg';

export function Login() {
  const { session } = useAuth();
  const location = useLocation();
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [verPassword, setVerPassword] = useState(false);
  const [recordarme, setRecordarme] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [aviso, setAviso] = useState<string | null>(null);
  const [enviando, setEnviando] = useState(false);
  const [enviandoReset, setEnviandoReset] = useState(false);

  if (session) {
    const destino = (location.state as { from?: string })?.from ?? '/';
    return <Navigate to={destino} replace />;
  }

  async function manejarLogin(e: FormEvent) {
    e.preventDefault();
    setError(null);
    setAviso(null);
    setEnviando(true);
    setRecordarSesion(recordarme);
    const { error } = await supabase.auth.signInWithPassword({ email: email.trim(), password });
    setEnviando(false);
    if (error) setError('Usuario o contraseña incorrectos');
  }

  async function manejarOlvide() {
    const correo = email.trim();
    if (!correo) {
      setError('Escribe tu correo arriba para poder enviarte el enlace');
      return;
    }
    setError(null);
    setEnviandoReset(true);
    const { error } = await supabase.auth.resetPasswordForEmail(correo);
    setEnviandoReset(false);
    if (error) setError('No se pudo enviar el enlace de recuperación');
    else setAviso('Te enviamos un enlace a tu correo para restablecer la contraseña');
  }

  const campo = 'w-full bg-black/25 border border-white/10 rounded-full text-gray-50 text-sm pl-11 py-3 placeholder-gray-400 focus:outline-none focus:border-emerald-400/70 focus:ring-2 focus:ring-emerald-500/25 transition disabled:opacity-60';

  return (
    <div className="relative min-h-screen w-full flex items-center justify-center p-4 overflow-hidden">
      {/* Fondo: girado en pantallas anchas, vertical en el celular */}
      <picture>
        <source media="(orientation: portrait)" srcSet={fondoMovil} />
        <img src={fondo} alt="" aria-hidden className="absolute inset-0 w-full h-full object-cover" />
      </picture>
      <div className="absolute inset-0 bg-gray-950/45" />

      {/* Tarjeta de acceso */}
      <div className="relative w-full max-w-sm rounded-md overflow-hidden shadow-[0_30px_80px_-10px_rgba(0,0,0,0.85)] page-fade">
        <img src={portada} alt="Portada de cómic" className="block w-full h-[clamp(170px,34vh,300px)] object-cover object-[center_22%]" />

        <div className="relative bg-gray-900 px-8 sm:px-14 pt-10 pb-8">
          <span aria-hidden className="absolute -top-5 left-1/2 -translate-x-1/2 w-10 h-10 rounded-full bg-gray-50 text-gray-900 flex items-center justify-center shadow-lg">
            <ChevronDown className="w-5 h-5" strokeWidth={3} />
          </span>

          <h1 className="text-center text-base font-semibold tracking-wide uppercase text-gray-50">Iniciar sesión</h1>

          <form onSubmit={manejarLogin} className="mt-6 flex flex-col gap-3">
            <div className="relative">
              <Icon.User className="absolute left-4 top-1/2 -translate-y-1/2 w-4 h-4 text-gray-300" />
              <input className={`${campo} pr-4`} type="email" placeholder="Correo electrónico" aria-label="Correo electrónico" autoComplete="username"
                value={email} onChange={e => setEmail(e.target.value)} disabled={enviando} required />
            </div>

            <div className="relative">
              <Icon.Lock className="absolute left-4 top-1/2 -translate-y-1/2 w-4 h-4 text-gray-300" />
              <input className={`${campo} pr-11`} type={verPassword ? 'text' : 'password'} placeholder="Contraseña" aria-label="Contraseña" autoComplete="current-password"
                value={password} onChange={e => setPassword(e.target.value)} disabled={enviando} required />
              <button type="button" tabIndex={-1} onClick={() => setVerPassword(v => !v)}
                aria-label={verPassword ? 'Ocultar contraseña' : 'Mostrar contraseña'}
                className="absolute right-4 top-1/2 -translate-y-1/2 text-gray-400 hover:text-gray-100 cursor-pointer">
                {verPassword ? <Icon.EyeOff className="w-4 h-4" /> : <Icon.Eye className="w-4 h-4" />}
              </button>
            </div>

            <div className="flex items-center justify-between gap-2 px-2 flex-wrap">
              <label className="flex items-center gap-1.5 text-xs text-gray-400 cursor-pointer select-none">
                <input type="checkbox" checked={recordarme} onChange={e => setRecordarme(e.target.checked)}
                  className="w-3.5 h-3.5 accent-emerald-500 cursor-pointer" />
                Recordarme
              </label>
              <button type="button" onClick={manejarOlvide} disabled={enviandoReset}
                className="text-xs text-gray-400 hover:text-gray-100 cursor-pointer disabled:opacity-50">
                {enviandoReset ? 'Enviando...' : '¿Olvidaste tu contraseña?'}
              </button>
            </div>

            {error && <p role="alert" className="text-xs text-center text-rose-400">{error}</p>}
            {aviso && <p role="status" className="text-xs text-center text-sage-400">{aviso}</p>}

            <button type="submit" disabled={enviando}
              className="self-center mt-3 px-10 py-2.5 rounded-full bg-gradient-to-r from-emerald-400 to-emerald-600 text-white text-sm font-semibold uppercase tracking-wide shadow-[0_8px_24px_-8px_rgba(225,29,66,0.9)] hover:brightness-110 transition cursor-pointer disabled:opacity-50">
              {enviando ? 'Ingresando...' : 'Entrar'}
            </button>
          </form>
        </div>
      </div>
    </div>
  );
}
