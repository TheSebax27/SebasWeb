import { useEffect, useState, type ReactNode } from 'react';
import { Link } from 'react-router-dom';
import {
  Calendar, CircleDollarSign, Clapperboard, Dumbbell, Film, Folder, Gamepad2, Goal,
  Images, LineChart, Music, SquarePen, Target, Ticket, TrendingDown, TrendingUp, Tv,
  Volleyball, type LucideIcon,
} from 'lucide-react';
import { supabase } from '../supabaseClient';
import { useAuth } from '../context/AuthContext';
import { useAlCambiar } from '../lib/cambios';
import { Icon, Skeleton } from '../components/UI';
import { calcularPosiciones } from '../lib/inversiones';
import { fechaLocal } from '../lib/utils';
import type { Operacion } from '../types';

/* ── Tipos ─────────────────────────────────────────────── */
interface DashStats {
  modulos: number; fotos: number;
  ingresosMes: number; gastosMes: number; balanceAnterior: number; curva: number[];
  metasActivas: number; metasCompletadas: number;
  peliculas: number; series: number; juegos: number;
  conciertosFui: number; conciertosPend: number; partidosFui: number; partidosPend: number;
  notas: number; ultimaNota: string | null;
  rutinas: number; posiciones: number; operaciones: number;
}

const fmt = (n: number) => new Intl.NumberFormat('es', { maximumFractionDigits: 0 }).format(n);

/* ── Colores por sección (clases completas para que Tailwind las genere) ── */
const TONOS = {
  amber:  { borde: 'border-l-amber-400',  fondo: 'from-amber-500/10',  caja: 'bg-amber-400 text-gray-950',  texto: 'text-amber-400' },
  orange: { borde: 'border-l-orange-500', fondo: 'from-orange-500/10', caja: 'bg-orange-500 text-gray-950', texto: 'text-orange-400' },
  teal:   { borde: 'border-l-teal-400',   fondo: 'from-orange-500/10', caja: 'bg-teal-500 text-gray-950',   texto: 'text-orange-400' },
  sky:    { borde: 'border-l-sky-400',    fondo: 'from-sky-500/10',    caja: 'bg-sky-400 text-gray-950',    texto: 'text-sky-400' },
  violet: { borde: 'border-l-violet-500', fondo: 'from-violet-500/10', caja: 'bg-violet-500 text-gray-50',  texto: 'text-violet-400' },
  pink:   { borde: 'border-l-pink-500',   fondo: 'from-pink-500/10',   caja: 'bg-pink-500 text-gray-50',    texto: 'text-pink-400' },
  green:  { borde: 'border-l-sage-400',   fondo: 'from-sage-400/10',   caja: 'bg-sage-400 text-gray-950',   texto: 'text-sage-400' },
};

function Tarjeta({ to, titulo, icono: Icono, tono, extra, children }: {
  to: string; titulo: string; icono: LucideIcon; tono: keyof typeof TONOS; extra?: ReactNode; children: ReactNode;
}) {
  const t = TONOS[tono];
  return (
    <Link to={to}
      className={`flex flex-col gap-4 rounded-2xl p-4 border border-gray-800 border-l-2 ${t.borde} bg-gradient-to-br ${t.fondo} via-gray-900/80 to-gray-900/80 card-lift`}>
      <div className="flex items-center gap-3">
        <span className={`w-9 h-9 rounded-lg flex items-center justify-center shrink-0 ${t.caja}`}><Icono className="w-5 h-5" /></span>
        <span className={`text-xs font-bold tracking-wider uppercase ${t.texto}`}>{titulo}</span>
        <span className="ml-auto">{extra}</span>
      </div>
      {children}
    </Link>
  );
}

function Cifra({ valor, label }: { valor: string | number; label: string }) {
  return (
    <div className="min-w-0">
      <div className="text-2xl font-bold text-gray-50 leading-none tabular-nums">{valor}</div>
      <div className="text-[11px] text-gray-500 mt-1.5">{label}</div>
    </div>
  );
}

function Mini({ valor, label, icono: Icono, color }: { valor: number; label: string; icono: LucideIcon; color: string }) {
  return (
    <div className="rounded-lg border border-gray-800 bg-gray-800/40 p-2.5">
      <div className="flex justify-between items-start gap-1">
        <span className="text-base font-bold text-gray-50 leading-none tabular-nums">{valor}</span>
        <Icono className={`w-4 h-4 ${color}`} />
      </div>
      <div className="text-[10px] text-gray-500 mt-1.5 leading-tight">{label}</div>
    </div>
  );
}

/** Balance acumulado día a día del mes. */
function Curva({ valores }: { valores: number[] }) {
  if (valores.length < 2) return null;
  const min = Math.min(...valores), max = Math.max(...valores);
  const puntos = valores.map((v, i) =>
    `${(i / (valores.length - 1)) * 100},${22 - ((v - min) / (max - min || 1)) * 20}`).join(' ');
  return (
    <svg viewBox="0 0 100 24" preserveAspectRatio="none" className="w-20 h-7 text-amber-400" aria-hidden="true">
      <polyline points={puntos} fill="none" stroke="currentColor" strokeWidth="1.5" vectorEffect="non-scaling-stroke" />
    </svg>
  );
}

function Anillo({ hechas, total }: { hechas: number; total: number }) {
  const largo = 2 * Math.PI * 16;
  return (
    <div className="relative w-12 h-12 shrink-0">
      <svg viewBox="0 0 40 40" className="w-full h-full -rotate-90" aria-hidden="true">
        <circle cx="20" cy="20" r="16" fill="none" strokeWidth="3" className="stroke-gray-700" />
        <circle cx="20" cy="20" r="16" fill="none" strokeWidth="3" strokeLinecap="round" className="stroke-orange-500"
          strokeDasharray={`${total ? (hechas / total) * largo : 0} ${largo}`} />
      </svg>
      <span className="absolute inset-0 flex items-center justify-center text-[10px] font-semibold text-gray-200">{hechas}/{total}</span>
    </div>
  );
}

/* ── Componente principal ───────────────────────────────── */
export function Dashboard() {
  const { perfil, tieneAcceso } = useAuth();
  const [stats, setStats] = useState<DashStats | null>(null);
  const [cargando, setCargando] = useState(true);

  useEffect(() => { cargar(); }, []);
  useAlCambiar('transacciones', cargar);
  useAlCambiar('notas', cargar);
  useAlCambiar('metas', cargar);

  async function cargar() {
    try {
      const ahora = new Date();
      const mesInicio = fechaLocal(new Date(ahora.getFullYear(), ahora.getMonth(), 1));
      const mesAnterior = fechaLocal(new Date(ahora.getFullYear(), ahora.getMonth() - 1, 1));

      const [
        { count: cModulos },
        { count: cFotos },
        { count: cSubFotos },
        { data: txsData },
        { data: metasData },
        { data: notasData, count: cNotas },
        { data: entertData },
        { data: conciertosData },
        { data: partidosData },
        { count: cRutinas },
        { data: opsData },
      ] = await Promise.all([
        supabase.from('modulos').select('*', { count: 'exact', head: true }),
        supabase.from('modulo_fotos').select('*', { count: 'exact', head: true }),
        supabase.from('submodulo_fotos').select('*', { count: 'exact', head: true }),
        supabase.from('transacciones').select('tipo, monto, fecha').gte('fecha', mesAnterior),
        supabase.from('metas').select('completada'),
        supabase.from('notas').select('actualizado_en', { count: 'exact' }).order('actualizado_en', { ascending: false }).limit(1),
        supabase.from('entretenimiento').select('tipo, estado'),
        supabase.from('conciertos').select('estado'),
        supabase.from('partidos').select('estado'),
        supabase.from('rutinas').select('*', { count: 'exact', head: true }),
        supabase.from('inversiones_operaciones').select('*'),
      ]);

      const txs = (txsData ?? []) as { tipo: string; monto: number; fecha: string }[];
      const delMes = txs.filter(t => t.fecha >= mesInicio);
      const conSigno = (t: { tipo: string; monto: number }) => (t.tipo === 'ingreso' ? t.monto : -t.monto);
      const sumaTipo = (tipo: string) => delMes.filter(t => t.tipo === tipo).reduce((s, t) => s + t.monto, 0);

      let acumulado = 0;
      const curva = Array.from({ length: ahora.getDate() }, (_, i) => {
        const dia = fechaLocal(new Date(ahora.getFullYear(), ahora.getMonth(), i + 1));
        acumulado += delMes.filter(t => t.fecha === dia).reduce((s, t) => s + conSigno(t), 0);
        return acumulado;
      });

      const metas = (metasData ?? []) as { completada: boolean }[];
      const entret = (entertData ?? []) as { tipo: string }[];
      const conciertos = (conciertosData ?? []) as { estado: string }[];
      const partidos = (partidosData ?? []) as { estado: string }[];

      setStats({
        modulos: cModulos ?? 0,
        fotos: (cFotos ?? 0) + (cSubFotos ?? 0),
        ingresosMes: sumaTipo('ingreso'),
        gastosMes: sumaTipo('gasto'),
        balanceAnterior: txs.filter(t => t.fecha < mesInicio).reduce((s, t) => s + conSigno(t), 0),
        curva,
        metasActivas: metas.filter(m => !m.completada).length,
        metasCompletadas: metas.filter(m => m.completada).length,
        peliculas: entret.filter(e => e.tipo === 'pelicula').length,
        series: entret.filter(e => e.tipo === 'serie').length,
        juegos: entret.filter(e => e.tipo === 'juego').length,
        conciertosFui: conciertos.filter(c => c.estado === 'fui').length,
        conciertosPend: conciertos.filter(c => c.estado === 'quiero_ir').length,
        partidosFui: partidos.filter(p => p.estado === 'fui').length,
        partidosPend: partidos.filter(p => p.estado === 'quiero_ir').length,
        notas: cNotas ?? 0,
        ultimaNota: (notasData as { actualizado_en: string }[] | null)?.[0]?.actualizado_en ?? null,
        rutinas: cRutinas ?? 0,
        posiciones: calcularPosiciones((opsData ?? []) as Operacion[]).filter(p => p.cantidad > 0).length,
        operaciones: (opsData ?? []).length,
      });
    } finally {
      setCargando(false);
    }
  }

  const ahora = new Date();
  const hora = ahora.getHours();
  const saludo = hora < 12 ? 'Buenos días' : hora < 19 ? 'Buenas tardes' : 'Buenas noches';
  const emoji = hora < 12 ? '🌤️' : hora < 19 ? '☀️' : '🌙';
  const nombre = (perfil?.nombre ?? perfil?.email ?? '').split(' ')[0];
  const mes = ahora.toLocaleDateString('es', { month: 'long', year: 'numeric' });

  const balance = stats ? stats.ingresosMes - stats.gastosMes : 0;
  const cambio = stats && stats.balanceAnterior !== 0
    ? ((balance - stats.balanceAnterior) / Math.abs(stats.balanceAnterior)) * 100 : null;
  const movido = stats ? stats.ingresosMes + stats.gastosMes : 0;

  return (
    <div className="max-w-5xl mx-auto px-4 sm:px-6 py-8 w-full page-fade">

      {/* Encabezado */}
      <div className="flex items-start justify-between gap-4 flex-wrap mb-8">
        <div className="min-w-0">
          <span className="inline-flex items-center gap-1.5 mb-4 px-3 py-1 rounded-full bg-emerald-500 text-[10px] font-bold tracking-wider uppercase text-gray-50 shadow-[0_0_18px_-4px_rgb(var(--acento)/0.8)]">
            <Icon.Sparkle className="w-3 h-3" /> Resumen · Dashboard
          </span>
          <h1 className="text-2xl sm:text-3xl font-bold text-gray-50 tracking-tight break-words">{saludo}, {nombre} {emoji}</h1>
          <p className="mt-2 flex items-center gap-2 text-sm text-gray-500">
            <Calendar className="w-3.5 h-3.5" />
            <span className="capitalize">{mes}</span> · Vista general de actividad
          </p>
        </div>

        {stats && tieneAcceso('finanzas') && (
          <Link to="/finanzas" className="flex items-center gap-3 rounded-xl border border-sage-900 bg-sage-950/60 px-4 py-3 shadow-[0_0_28px_-12px_rgba(52,211,153,0.6)]">
            <span className="w-8 h-8 rounded-lg bg-sage-900 flex items-center justify-center text-sage-400">
              {balance >= 0 ? <TrendingUp className="w-4 h-4" /> : <TrendingDown className="w-4 h-4" />}
            </span>
            <span>
              <span className="block text-[10px] font-semibold tracking-wider uppercase text-gray-500">
                Balance {ahora.toLocaleDateString('es', { month: 'short' })}
              </span>
              <span className={`text-xl font-bold tabular-nums ${balance >= 0 ? 'text-sage-400' : 'text-rose-400'}`}>
                {balance >= 0 ? '+' : ''}{fmt(balance)}
              </span>
            </span>
            {cambio !== null && (
              <span title="Frente al mes anterior"
                className={`text-[10px] font-semibold px-2 py-0.5 rounded-full ${cambio >= 0 ? 'bg-sage-900 text-sage-400' : 'bg-rose-950 text-rose-400'}`}>
                {cambio >= 0 ? '+' : ''}{cambio.toLocaleString('es', { maximumFractionDigits: 1 })}%
              </span>
            )}
          </Link>
        )}
      </div>

      {cargando ? (
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-4">
          {Array.from({ length: 6 }).map((_, i) => <Skeleton key={i} className="border border-gray-800 rounded-2xl h-32" />)}
        </div>
      ) : stats ? (
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-4">

          {tieneAcceso('galeria') && (
            <Tarjeta to="/tableros" titulo="Tableros" icono={Folder} tono="amber">
              <div className="flex items-end gap-6">
                <Cifra valor={stats.modulos} label="Módulos" />
                <div className="border-l border-gray-800 pl-6"><Cifra valor={fmt(stats.fotos)} label="Fotos" /></div>
                <Images className="w-9 h-9 ml-auto text-gray-600" aria-hidden="true" />
              </div>
            </Tarjeta>
          )}

          {tieneAcceso('finanzas') && (
            <Tarjeta to="/finanzas" titulo="Finanzas" icono={CircleDollarSign} tono="amber" extra={<Curva valores={stats.curva} />}>
              <div className="flex justify-between items-end gap-3">
                <div className="flex flex-col gap-1.5 min-w-0">
                  <span className="flex items-center gap-2 flex-wrap">
                    <span className="text-xl font-bold text-gray-50 tabular-nums">{fmt(stats.ingresosMes)}</span>
                    <span className="text-[10px] px-1.5 py-0.5 rounded bg-sage-950 text-sage-400">Ingresos</span>
                  </span>
                  <span className="flex items-center gap-2">
                    <span className="text-sm font-semibold text-gray-200 tabular-nums">{fmt(stats.gastosMes)}</span>
                    <span className="text-[10px] px-1.5 py-0.5 rounded bg-rose-950 text-rose-400">Gastos</span>
                  </span>
                </div>
                <div className="text-right">
                  <div className="text-xl font-bold text-gray-50 tabular-nums">{fmt(balance)}</div>
                  <div className="text-[11px] text-gray-500">Balance</div>
                </div>
              </div>
              {movido > 0 && (
                <div className="flex h-1 rounded-full overflow-hidden" aria-hidden="true">
                  <span className="bg-sage-400" style={{ width: `${(stats.ingresosMes / movido) * 100}%` }} />
                  <span className="flex-1 bg-emerald-500" />
                </div>
              )}
            </Tarjeta>
          )}

          {tieneAcceso('inversiones') && (
            <Tarjeta to="/inversiones" titulo="Inversiones" icono={LineChart} tono="green">
              <div className="grid grid-cols-2 gap-3">
                <Cifra valor={stats.posiciones} label="Posiciones" />
                <Cifra valor={stats.operaciones} label="Operaciones" />
              </div>
            </Tarjeta>
          )}

          {tieneAcceso('metas') && (
            <Tarjeta to="/metas" titulo="Metas" icono={Target} tono="orange">
              <div className="flex items-center justify-between gap-3">
                <Cifra valor={stats.metasActivas} label="Activas" />
                <Cifra valor={stats.metasCompletadas} label="Completadas" />
                <Cifra valor={stats.metasActivas + stats.metasCompletadas} label="Total" />
                <Anillo hechas={stats.metasCompletadas} total={stats.metasActivas + stats.metasCompletadas} />
              </div>
            </Tarjeta>
          )}

          {tieneAcceso('gym') && (
            <Tarjeta to="/gym" titulo="Gym" icono={Dumbbell} tono="teal">
              <div className="flex items-end justify-between gap-3">
                <Cifra valor={stats.rutinas} label="Rutinas" />
                <div className="flex items-end gap-1.5 h-9" aria-hidden="true">
                  {[18, 28, 22, 34, 26, 36, 24].map((h, i) => (
                    <span key={i} className={`w-1.5 rounded-full ${i % 2 ? 'bg-orange-500/70' : 'bg-sky-400/70'}`} style={{ height: h }} />
                  ))}
                </div>
              </div>
            </Tarjeta>
          )}

          {tieneAcceso('notas') && (
            <Tarjeta to="/notas" titulo="Notas" icono={SquarePen} tono="sky">
              <div className="flex items-end justify-between gap-3">
                <Cifra valor={stats.notas} label="Notas" />
                {stats.ultimaNota && (
                  <span className="text-[10px] px-2 py-1 rounded-full bg-sky-950 text-sky-400">
                    Última: {new Date(stats.ultimaNota).toLocaleDateString('es', { day: 'numeric', month: 'short' })}
                  </span>
                )}
              </div>
            </Tarjeta>
          )}

          {tieneAcceso('entretenimiento') && (
            <Tarjeta to="/entretenimiento" titulo="Entretenimiento" icono={Clapperboard} tono="violet">
              <div className="grid grid-cols-3 gap-2">
                <Mini valor={stats.peliculas} label="Películas" icono={Film} color="text-violet-400" />
                <Mini valor={stats.series} label="Series" icono={Tv} color="text-violet-400" />
                <Mini valor={stats.juegos} label="Juegos" icono={Gamepad2} color="text-violet-400" />
              </div>
            </Tarjeta>
          )}

          {tieneAcceso('eventos') && (
            <Tarjeta to="/eventos" titulo="Eventos" icono={Music} tono="pink">
              <div className="grid grid-cols-2 gap-2">
                <Mini valor={stats.conciertosFui} label="Conciertos fui" icono={Ticket} color="text-pink-400" />
                <Mini valor={stats.conciertosPend} label="Conciertos pend." icono={Calendar} color="text-pink-400" />
                <Mini valor={stats.partidosFui} label="Partidos fui" icono={Goal} color="text-pink-400" />
                <Mini valor={stats.partidosPend} label="Partidos pend." icono={Volleyball} color="text-pink-400" />
              </div>
            </Tarjeta>
          )}

        </div>
      ) : null}
    </div>
  );
}
