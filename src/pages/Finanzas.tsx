import { useEffect, useMemo, useState } from 'react';
import * as Dialog from '@radix-ui/react-dialog';
import { ArrowDown, ArrowDownRight, ArrowUp, ArrowUpDown, ArrowUpRight, Calendar, ChevronLeft, ChevronRight, Folder, Plus, Trash2 } from 'lucide-react';
import { useAuth } from '../context/AuthContext';
import { useAlCambiar } from '../lib/cambios';
import { fechaLocal } from '../lib/utils';
import { supabase } from '../supabaseClient';
import { Transaccion, CategoriaFinanzas, TipoTransaccion, Prestamo, TipoPrestamo, EstadoPrestamo, Credito, TipoCredito } from '../types';
import { PageHeader, Btn, Field, StatTile, EmptyState, ConfirmDialog, Icon, Skeleton, Modal, inputCls, selectCls } from '../components/UI';

/* ── Helpers ── */
const MESES = ['Enero','Febrero','Marzo','Abril','Mayo','Junio','Julio','Agosto','Septiembre','Octubre','Noviembre','Diciembre'];
function primerDia(y: number, m: number) { return `${y}-${String(m+1).padStart(2,'0')}-01`; }
function ultimoDia(y: number, m: number) { return new Date(y, m+1, 0).toISOString().slice(0,10); }
function fmt(n: number) { return n.toLocaleString('es', { minimumFractionDigits: 2, maximumFractionDigits: 2 }); }
function fmtFecha(iso: string) { const [y,m,d]=iso.split('-'); return `${d} ${MESES[+m-1].slice(0,3)} ${y}`; }
function hoyIso() { return fechaLocal(); }

const TX0  = { tipo: 'gasto' as TipoTransaccion, categoria_id: '', monto: '', descripcion: '', fecha: hoyIso() };
const CAT0 = { nombre: '', tipo: 'gasto' as 'ingreso'|'gasto'|'ambos', emoji: '' };
const PR0  = { tipo: 'prestado' as TipoPrestamo, persona: '', monto: '', descripcion: '', fecha: hoyIso() };
const CR0  = { nombre: '', entidad: '', tipo: 'credito' as TipoCredito, monto_total: '', cuotas_total: '', monto_cuota: '', tasa_interes: '', fecha_inicio: hoyIso(), fecha_proximo_pago: '', descripcion: '' };

/* ── Helpers de créditos ── */
function diasHasta(iso: string): number {
  const hoy = new Date(); hoy.setHours(0,0,0,0);
  return Math.round((new Date(iso).getTime() - hoy.getTime()) / 86400000);
}
function sumarMes(iso: string): string {
  const d = new Date(iso);
  d.setMonth(d.getMonth() + 1);
  return d.toISOString().slice(0,10);
}
const TIPO_CREDITO_LABEL: Record<TipoCredito, string> = {
  credito: '🏦 Crédito', tarjeta: '💳 Tarjeta', hipoteca: '🏠 Hipoteca', vehiculo: '🚗 Vehículo', otro: '📄 Otro',
};

/* ── Tarjetas de totales ── */
function acumulado(txs: Transaccion[], tipo: TipoTransaccion) {
  let suma = 0;
  return txs.filter(t => t.tipo === tipo).sort((a, b) => a.fecha.localeCompare(b.fecha))
    .map(t => (suma += +t.monto));
}

const TONO_MONTO = {
  ingreso: { caja: 'border-sage-900 bg-sage-950/70', texto: 'text-sage-400' },
  gasto:   { caja: 'border-rose-900 bg-rose-950/40', texto: 'text-rose-400' },
  balance: { caja: 'border-gray-800 bg-gray-900/80', texto: 'text-gray-50' },
};

function TarjetaMonto({ tono, label, monto, serie = [], porcentaje = null }: {
  tono: keyof typeof TONO_MONTO; label: string; monto: number; serie?: number[]; porcentaje?: number | null;
}) {
  const t = TONO_MONTO[tono];
  const puntos = [0, ...serie];
  const max = Math.max(...puntos) || 1;
  const linea = puntos.map((v, i) => `${(i / (puntos.length - 1)) * 100},${22 - (v / max) * 20}`).join(' ');
  return (
    <div className={`rounded-xl border p-4 ${t.caja}`}>
      <div className={`flex items-center gap-1.5 text-xl font-bold tabular-nums ${t.texto}`}>
        ${fmt(monto)}
        {tono === 'ingreso' && <ArrowUpRight className="w-4 h-4" />}
        {tono === 'gasto' && <ArrowDownRight className="w-4 h-4" />}
      </div>
      <div className="flex items-end justify-between gap-2 mt-1 min-h-6">
        <span className="text-[10px] font-semibold tracking-wider uppercase text-gray-500">{label}</span>
        {serie.length > 0 && (
          <svg viewBox="0 0 100 24" preserveAspectRatio="none" className={`w-16 h-6 ${t.texto}`} aria-hidden="true">
            <polyline points={linea} fill="none" stroke="currentColor" strokeWidth="1.5" vectorEffect="non-scaling-stroke" />
          </svg>
        )}
        {porcentaje !== null && (
          <span title="Parte de los ingresos que no se gastó"
            className={`text-[10px] font-semibold px-2 py-0.5 rounded-full ${porcentaje >= 0 ? 'bg-sage-950 text-sage-400' : 'bg-rose-950 text-rose-400'}`}>
            {porcentaje >= 0 ? '+' : ''}{porcentaje.toLocaleString('es', { maximumFractionDigits: 1 })}%
          </span>
        )}
      </div>
    </div>
  );
}

/* ── Componente ── */
export function Finanzas() {
  const { puedeEditar } = useAuth();
  const canEdit = puedeEditar('finanzas');
  const hoy = new Date();
  const [anio, setAnio] = useState(hoy.getFullYear());
  const [mes,  setMes]  = useState(hoy.getMonth());
  const [tab,  setTab]  = useState<'movimientos'|'prestamos'|'creditos'>('movimientos');
  const [modoGeneral, setModoGeneral] = useState(false);

  /* Transacciones */
  const [txs,     setTxs]     = useState<Transaccion[]>([]);
  const [cats,    setCats]    = useState<CategoriaFinanzas[]>([]);
  const [cargTx,  setCargTx]  = useState(true);
  const [showTx,  setShowTx]  = useState(false);
  const [showCats,setShowCats]= useState(false);
  const [formTx,  setFormTx]  = useState(TX0);
  const [formCat, setFormCat] = useState(CAT0);
  const [guardandoTx,  setGuardandoTx]  = useState(false);
  const [guardandoCat, setGuardandoCat] = useState(false);
  const [errTx,  setErrTx]   = useState<string|null>(null);
  const [errCat, setErrCat]  = useState<string|null>(null);
  const [confirmTx, setConfirmTx] = useState<Transaccion|null>(null);
  const [txDetalle, setTxDetalle] = useState<Transaccion|null>(null);
  const [confirmCat, setConfirmCat] = useState<CategoriaFinanzas|null>(null);

  /* Préstamos */
  const [prestamos,    setPrestamos]    = useState<Prestamo[]>([]);
  const [cargPr,       setCargPr]       = useState(true);
  const [showFormPr,   setShowFormPr]   = useState(false);
  const [formPr,       setFormPr]       = useState(PR0);
  const [guardandoPr,  setGuardandoPr]  = useState(false);
  const [errPr,        setErrPr]        = useState<string|null>(null);
  const [devolviendo,  setDevolviendo]  = useState<string|null>(null); // id del préstamo
  const [formDev,      setFormDev]      = useState({ monto: '', fecha: hoyIso() });
  const [guardandoDev, setGuardandoDev] = useState(false);
  const [errDev,       setErrDev]       = useState<string|null>(null);
  const [confirmPr,    setConfirmPr]    = useState<Prestamo|null>(null);
  const [verSaldados,  setVerSaldados]  = useState(() => localStorage.getItem('sebasweb:ver-saldados') !== 'no');
  function alternarSaldados() {
    localStorage.setItem('sebasweb:ver-saldados', verSaldados ? 'no' : 'si');
    setVerSaldados(!verSaldados);
  }
  const [selPr,        setSelPr]        = useState<Set<string>>(new Set());

  /* Créditos */
  const [creditos,     setCreditos]     = useState<Credito[]>([]);
  const [cargCr,       setCargCr]       = useState(true);
  const [showFormCr,   setShowFormCr]   = useState(false);
  const [formCr,       setFormCr]       = useState(CR0);
  const [guardandoCr,  setGuardandoCr]  = useState(false);
  const [errCr,        setErrCr]        = useState<string|null>(null);
  const [pagandoCr,    setPagandoCr]    = useState<string|null>(null);
  const [fechaPagoCr,  setFechaPagoCr]  = useState(hoyIso());
  const [guardandoPago,setGuardandoPago]= useState(false);
  const [confirmCr,    setConfirmCr]    = useState<Credito|null>(null);

  /* Filtros movimientos (client-side, sin refetch) */
  const [filtroTipo, setFiltroTipo] = useState<'todos'|'ingreso'|'gasto'>('todos');
  const [filtroCat,  setFiltroCat]  = useState<string>('');
  const [agrupacion, setAgrupacion] = useState<'fecha'|'categoria'|'tipo'>('fecha');

  /* ── Carga ── */
  async function cargarCats() {
    const { data } = await supabase.from('categorias_finanzas').select('*').order('nombre');
    setCats((data as CategoriaFinanzas[]) ?? []);
  }
  async function cargarTxs(general = modoGeneral) {
    setCargTx(true);
    let q = supabase.from('transacciones')
      .select('*, categorias_finanzas(*)')
      .order('fecha',{ascending:false}).order('creado_en',{ascending:false});
    if (!general) q = q.gte('fecha', primerDia(anio,mes)).lte('fecha', ultimoDia(anio,mes));
    else q = q.limit(300);
    try {
      const { data } = await q;
      setTxs((data as Transaccion[]) ?? []);
    } finally {
      setCargTx(false);
    }
  }
  async function cargarPrestamos() {
    setCargPr(true);
    try {
      const { data } = await supabase.from('prestamos').select('*').order('fecha',{ascending:false});
      setPrestamos((data as Prestamo[]) ?? []);
    } finally {
      setCargPr(false);
    }
  }

  async function cargarCreditos() {
    setCargCr(true);
    try {
      const { data } = await supabase.from('creditos').select('*').order('creado_en', { ascending: false });
      setCreditos((data as Credito[]) ?? []);
    } finally {
      setCargCr(false);
    }
  }

  useEffect(() => { cargarCats(); cargarPrestamos(); cargarCreditos(); }, []);
  useEffect(() => { cargarTxs(modoGeneral); }, [anio, mes, modoGeneral]);
  useAlCambiar('transacciones', () => cargarTxs());

  function mesPrev() { if(mes===0){setMes(11);setAnio(a=>a-1);}else setMes(m=>m-1); }
  function mesSig()  { if(mes===11){setMes(0);setAnio(a=>a+1);}else setMes(m=>m+1); }

  /* ── Stats (memoizados: no se recalculan en cada tecleo de los forms) ── */
  const { ingresos, gastos, balance } = useMemo(() => {
    const ingresos = txs.filter(t=>t.tipo==='ingreso').reduce((s,t)=>s+ +t.monto,0);
    const gastos   = txs.filter(t=>t.tipo==='gasto').reduce((s,t)=>s+ +t.monto,0);
    return { ingresos, gastos, balance: ingresos - gastos };
  }, [txs]);

  const { porCobrar, porPagar, prestamosActivos } = useMemo(() => ({
    porCobrar: prestamos
      .filter(p=>p.tipo==='prestado' && p.estado!=='saldado')
      .reduce((s,p)=>s + (+p.monto - +p.monto_devuelto), 0),
    porPagar: prestamos
      .filter(p=>p.tipo==='recibido' && p.estado!=='saldado')
      .reduce((s,p)=>s + (+p.monto - +p.monto_devuelto), 0),
    prestamosActivos: prestamos.filter(p=>p.estado!=='saldado').length,
  }), [prestamos]);

  /* ── Transacciones CRUD ── */
  async function crearTx() {
    if(!formTx.monto||+formTx.monto<=0){setErrTx('El monto debe ser mayor a 0');return;}
    setGuardandoTx(true); setErrTx(null);
    const { error } = await supabase.from('transacciones').insert({
      tipo:formTx.tipo, categoria_id:formTx.categoria_id||null,
      monto:parseFloat(formTx.monto), descripcion:formTx.descripcion.trim()||null, fecha:formTx.fecha,
    });
    setGuardandoTx(false);
    if(error){setErrTx(error.message);return;}
    setFormTx(TX0); setShowTx(false); cargarTxs();
  }

  async function eliminarTx() {
    if(!confirmTx) return;
    await supabase.from('transacciones').delete().eq('id',confirmTx.id);
    setConfirmTx(null); cargarTxs();
  }

  async function crearCat() {
    if(!formCat.nombre.trim()){setErrCat('El nombre es obligatorio');return;}
    setGuardandoCat(true); setErrCat(null);
    const { data, error } = await supabase.from('categorias_finanzas')
      .insert({nombre:formCat.nombre.trim(),tipo:formCat.tipo,emoji:formCat.emoji.trim()||null})
      .select().single();
    setGuardandoCat(false);
    if(error){setErrCat(error.message);return;}
    setCats(p=>[...p,data as CategoriaFinanzas].sort((a,b)=>a.nombre.localeCompare(b.nombre)));
    setFormCat(CAT0);
  }

  async function eliminarCat() {
    if(!confirmCat) return;
    await supabase.from('categorias_finanzas').delete().eq('id',confirmCat.id);
    setCats(p=>p.filter(c=>c.id!==confirmCat.id));
    setConfirmCat(null);
  }

  /* ── Préstamos CRUD ── */
  async function crearPrestamo() {
    if(!formPr.persona.trim()){setErrPr('El nombre es obligatorio');return;}
    if(!formPr.monto||+formPr.monto<=0){setErrPr('El monto debe ser mayor a 0');return;}
    setGuardandoPr(true); setErrPr(null);

    const { error } = await supabase.from('prestamos').insert({
      tipo: formPr.tipo,
      persona: formPr.persona.trim(),
      monto: parseFloat(formPr.monto),
      descripcion: formPr.descripcion.trim()||null,
      fecha: formPr.fecha,
    });
    if(error){setErrPr(error.message); setGuardandoPr(false); return;}

    // Crear transacción automática
    const esPrestado = formPr.tipo === 'prestado';
    await supabase.from('transacciones').insert({
      tipo: esPrestado ? 'gasto' : 'ingreso',
      categoria_id: null,
      monto: parseFloat(formPr.monto),
      descripcion: esPrestado
        ? `🤝 Préstamo a ${formPr.persona.trim()}`
        : `💳 Préstamo de ${formPr.persona.trim()}`,
      fecha: formPr.fecha,
    });

    setGuardandoPr(false);
    setFormPr(PR0); setShowFormPr(false);
    cargarPrestamos(); cargarTxs();
  }

  async function registrarDevolucion(prestamo: Prestamo) {
    const montoNum = parseFloat(formDev.monto);
    const pendiente = +prestamo.monto - +prestamo.monto_devuelto;
    if(!formDev.monto || montoNum <= 0){setErrDev('El monto debe ser mayor a 0');return;}
    if(montoNum > pendiente){setErrDev(`El máximo a devolver es $${fmt(pendiente)}`);return;}

    setGuardandoDev(true); setErrDev(null);

    const nuevoDevuelto = +prestamo.monto_devuelto + montoNum;
    const nuevoEstado: EstadoPrestamo = nuevoDevuelto >= +prestamo.monto ? 'saldado' : 'parcial';

    await supabase.from('prestamos').update({
      monto_devuelto: nuevoDevuelto,
      estado: nuevoEstado,
      fecha_devolucion: nuevoEstado === 'saldado' ? formDev.fecha : prestamo.fecha_devolucion,
    }).eq('id', prestamo.id);

    // Transacción inversa
    const esPrestado = prestamo.tipo === 'prestado';
    await supabase.from('transacciones').insert({
      tipo: esPrestado ? 'ingreso' : 'gasto',
      categoria_id: null,
      monto: montoNum,
      descripcion: esPrestado
        ? `🤝 Devolución de ${prestamo.persona}`
        : `💳 Pago a ${prestamo.persona}`,
      fecha: formDev.fecha,
    });

    setGuardandoDev(false);
    setDevolviendo(null); setFormDev({ monto: '', fecha: hoyIso() });
    cargarPrestamos(); cargarTxs();
  }

  async function eliminarPrestamo() {
    if(!confirmPr) return;
    await supabase.from('prestamos').delete().eq('id', confirmPr.id);
    setConfirmPr(null); cargarPrestamos();
  }

  /* ── Créditos CRUD ── */
  async function crearCredito() {
    if(!formCr.nombre.trim()){setErrCr('El nombre es obligatorio');return;}
    if(!formCr.monto_total||+formCr.monto_total<=0){setErrCr('El monto total debe ser mayor a 0');return;}
    if(!formCr.cuotas_total||+formCr.cuotas_total<=0){setErrCr('Las cuotas deben ser mayor a 0');return;}
    if(!formCr.monto_cuota||+formCr.monto_cuota<=0){setErrCr('El monto de cuota debe ser mayor a 0');return;}
    setGuardandoCr(true); setErrCr(null);

    const proximo = formCr.fecha_proximo_pago || sumarMes(formCr.fecha_inicio);
    const { error } = await supabase.from('creditos').insert({
      nombre: formCr.nombre.trim(),
      entidad: formCr.entidad.trim() || null,
      tipo: formCr.tipo,
      monto_total: parseFloat(formCr.monto_total),
      cuotas_total: parseInt(formCr.cuotas_total),
      monto_cuota: parseFloat(formCr.monto_cuota),
      tasa_interes: formCr.tasa_interes ? parseFloat(formCr.tasa_interes) : null,
      fecha_inicio: formCr.fecha_inicio,
      fecha_proximo_pago: proximo,
      descripcion: formCr.descripcion.trim() || null,
    });
    setGuardandoCr(false);
    if(error){setErrCr(error.message);return;}
    setFormCr(CR0); setShowFormCr(false); cargarCreditos();
  }

  async function registrarPago(cr: Credito) {
    setGuardandoPago(true);
    const nuevasCuotas = cr.cuotas_pagadas + 1;
    const saldado = nuevasCuotas >= cr.cuotas_total;
    const nuevoProximo = saldado ? cr.fecha_proximo_pago : sumarMes(cr.fecha_proximo_pago ?? hoyIso());

    await supabase.from('creditos').update({
      cuotas_pagadas: nuevasCuotas,
      estado: saldado ? 'pagado' : 'activo',
      fecha_proximo_pago: nuevoProximo,
    }).eq('id', cr.id);

    // Transacción automática de gasto
    await supabase.from('transacciones').insert({
      tipo: 'gasto',
      categoria_id: null,
      monto: +cr.monto_cuota,
      descripcion: `${TIPO_CREDITO_LABEL[cr.tipo]} ${cr.nombre} — cuota ${nuevasCuotas}/${cr.cuotas_total}`,
      fecha: fechaPagoCr,
    });

    setGuardandoPago(false);
    setPagandoCr(null); setFechaPagoCr(hoyIso());
    cargarCreditos(); cargarTxs();
  }

  async function eliminarCredito() {
    if(!confirmCr) return;
    await supabase.from('creditos').delete().eq('id', confirmCr.id);
    setConfirmCr(null); cargarCreditos();
  }

  /* ── Filtros y agrupaciones (client-side) ── */
  const catsFiltradas = cats.filter(c=>c.tipo===formTx.tipo||c.tipo==='ambos');

  const txsFiltradas = useMemo(() =>
    txs
      .filter(t => filtroTipo === 'todos' || t.tipo === filtroTipo)
      .filter(t => !filtroCat || t.categoria_id === filtroCat),
  [txs, filtroTipo, filtroCat]);

  type Grupo = { key: string; label: string; sublabel?: string; items: Transaccion[]; totalNum?: number };

  const grupos: Grupo[] = useMemo(() => {
    if (agrupacion === 'fecha') {
      const map = new Map<string, Transaccion[]>();
      for (const tx of txsFiltradas) {
        const arr = map.get(tx.fecha) ?? []; arr.push(tx); map.set(tx.fecha, arr);
      }
      return Array.from(map.entries()).map(([fecha, items]) => ({ key: fecha, label: fmtFecha(fecha), items }));
    }
    if (agrupacion === 'categoria') {
      const map = new Map<string, Transaccion[]>();
      for (const tx of txsFiltradas) {
        const key = tx.categoria_id ?? '__sin__';
        const arr = map.get(key) ?? []; arr.push(tx); map.set(key, arr);
      }
      return Array.from(map.entries())
        .sort(([a],[b]) => a==='__sin__' ? 1 : b==='__sin__' ? -1 : a.localeCompare(b))
        .map(([key, items]) => {
          const cat = items[0]?.categorias_finanzas;
          const totalNum = items.reduce((s,t) => s + (t.tipo==='ingreso'?+t.monto:-+t.monto), 0);
          return { key, label: cat ? `${cat.emoji??'📌'} ${cat.nombre}` : '📂 Sin categoría', items, totalNum };
        });
    }
    // tipo
    const ings  = txsFiltradas.filter(t=>t.tipo==='ingreso');
    const gsts  = txsFiltradas.filter(t=>t.tipo==='gasto');
    const result: Grupo[] = [];
    if (ings.length) result.push({ key:'ingreso', label:'↓ Ingresos', items:ings, totalNum:ings.reduce((s,t)=>s+ +t.monto,0) });
    if (gsts.length) result.push({ key:'gasto',   label:'↑ Gastos',   items:gsts, totalNum:gsts.reduce((s,t)=>s+ +t.monto,0) });
    return result;
  }, [txsFiltradas, agrupacion]);

  /* ── Agrupación de préstamos ── */
  // Personas ya usadas (la más reciente primero), con lo que hay pendiente con cada una.
  const personas = new Map<string, { nombre: string; teDebe: number; debes: number }>();
  for (const p of prestamos) {
    const clave = p.persona.trim().toLowerCase();
    const s = personas.get(clave) ?? { nombre: p.persona.trim(), teDebe: 0, debes: 0 };
    const pendiente = p.estado === 'saldado' ? 0 : +p.monto - +p.monto_devuelto;
    if (p.tipo === 'prestado') s.teDebe += pendiente; else s.debes += pendiente;
    personas.set(clave, s);
  }
  const escrito = formPr.persona.trim().toLowerCase();
  const sugeridos = [...personas.entries()].filter(([clave]) => clave.includes(escrito) && clave !== escrito).map(([, s]) => s);

  const prestadosPendientes = prestamos.filter(p=>p.tipo==='prestado' && p.estado!=='saldado');
  const recibidosPendientes = prestamos.filter(p=>p.tipo==='recibido' && p.estado!=='saldado');
  const historial           = prestamos.filter(p=>p.estado==='saldado');

  /* ── UI helpers ── */
  function estadoBadge(p: Prestamo) {
    if(p.estado==='saldado')  return <span className="text-[10px] font-semibold px-2 py-0.5 rounded-full bg-sage-950 text-sage-400 border border-sage-900">Saldado</span>;
    if(p.estado==='parcial')  return <span className="text-[10px] font-semibold px-2 py-0.5 rounded-full bg-amber-950/50 text-amber-400 border border-amber-900">Parcial</span>;
    return <span className="text-[10px] font-semibold px-2 py-0.5 rounded-full bg-gray-800 text-gray-400 border border-gray-700">Pendiente</span>;
  }

  function toggleSel(id: string) {
    setSelPr(prev => {
      const next = new Set(prev);
      next.has(id) ? next.delete(id) : next.add(id);
      return next;
    });
  }

  function FilaPrestamo({ p, color }: { p: Prestamo; color: 'emerald'|'rose' }) {
    const seleccionado = selPr.has(p.id);
    const pendiente = +p.monto - +p.monto_devuelto;
    const pct = Math.round((+p.monto_devuelto / +p.monto) * 100);
    const estaDevolviendo = devolviendo === p.id;

    return (
      <div className={`card-lift bg-gray-900/70 backdrop-blur-sm border rounded-xl overflow-hidden ${seleccionado ? (color==='emerald'?'border-emerald-700':'border-rose-700') : 'border-gray-800'}`}>
        {/* Cabecera */}
        <div className="px-4 py-3 flex items-start gap-3">
          <button
            onClick={() => toggleSel(p.id)}
            className={`w-5 h-5 mt-2 rounded border-2 flex items-center justify-center shrink-0 transition-colors cursor-pointer ${seleccionado ? (color==='emerald'?'bg-emerald-500 border-emerald-500':'bg-rose-500 border-rose-500') : 'border-gray-600 hover:border-gray-400'}`}
          >
            {seleccionado && <svg className="w-3 h-3 text-white" fill="none" stroke="currentColor" strokeWidth="3" viewBox="0 0 24 24"><path strokeLinecap="round" strokeLinejoin="round" d="M5 13l4 4L19 7"/></svg>}
          </button>
          <div className={`w-9 h-9 rounded-full flex items-center justify-center text-base shrink-0 ${color==='emerald'?'bg-emerald-950/60 border border-emerald-900':'bg-rose-950/60 border border-rose-900'}`}>
            {color==='emerald' ? '🤝' : '💳'}
          </div>
          <div className="flex-1 min-w-0">
            <div className="flex items-center gap-2 flex-wrap">
              <span className="text-sm font-semibold text-gray-100">{p.persona}</span>
              {estadoBadge(p)}
            </div>
            {p.descripcion && <p className="text-xs text-gray-500 mt-0.5">{p.descripcion}</p>}
            <p className="text-[11px] text-gray-600 mt-0.5">{fmtFecha(p.fecha)}</p>
          </div>
          <div className="text-right shrink-0">
            <div className={`text-sm font-semibold ${p.estado==='saldado'?'text-gray-400':color==='emerald'?'text-emerald-400':'text-rose-400'}`}>
              ${fmt(+p.monto)}
            </div>
            {p.estado !== 'saldado' && (
              <div className="text-[11px] text-gray-500">Pendiente: ${fmt(pendiente)}</div>
            )}
          </div>
        </div>

        {/* Barra de progreso */}
        {p.estado !== 'saldado' && p.monto_devuelto > 0 && (
          <div className="px-4 pb-2">
            <div className="h-1 bg-gray-800 rounded-full overflow-hidden">
              <div className={`h-full rounded-full transition-all ${color==='emerald'?'bg-emerald-500':'bg-rose-500'}`} style={{width:`${pct}%`}} />
            </div>
            <p className="text-[10px] text-gray-600 mt-1">{pct}% devuelto</p>
          </div>
        )}

        {/* Acciones */}
        {p.estado !== 'saldado' && (
          <div className="px-4 pb-3">
            {estaDevolviendo ? (
              <div className="flex flex-col gap-2 pt-1 border-t border-gray-800">
                <div className="grid grid-cols-2 gap-2">
                  <Field label="Monto a devolver">
                    <input className={inputCls} type="number" placeholder={`Máx. $${fmt(pendiente)}`}
                      value={formDev.monto} onChange={e=>setFormDev({...formDev,monto:e.target.value})} autoFocus />
                  </Field>
                  <Field label="Fecha">
                    <input className={inputCls} type="date" value={formDev.fecha} onChange={e=>setFormDev({...formDev,fecha:e.target.value})} />
                  </Field>
                </div>
                {errDev && <p className="text-xs text-rose-400">{errDev}</p>}
                <div className="flex gap-2 flex-wrap">
                  <Btn variant="ghost" size="sm" onClick={() => setFormDev({...formDev, monto: String(pendiente)})}>
                    Saldo total (${fmt(pendiente)})
                  </Btn>
                  <Btn variant="primary" size="sm" onClick={() => registrarDevolucion(p)} disabled={guardandoDev}>
                    {guardandoDev ? 'Guardando...' : 'Confirmar'}
                  </Btn>
                  <Btn variant="text" size="sm" onClick={() => { setDevolviendo(null); setErrDev(null); setFormDev({monto:'',fecha:hoyIso()}); }}>
                    Cancelar
                  </Btn>
                </div>
              </div>
            ) : (
              <div className="flex items-center gap-2 pt-2 border-t border-gray-800">
                {canEdit && (
                  <Btn variant="ghost" size="sm" onClick={() => { setDevolviendo(p.id); setErrDev(null); }}>
                    {color==='emerald' ? '+ Registrar devolución' : '+ Registrar pago'}
                  </Btn>
                )}
                {canEdit && (
                  <button onClick={() => setConfirmPr(p)}
                    className="ml-auto text-gray-700 hover:text-rose-400 transition-colors cursor-pointer p-1">
                    <svg className="w-3.5 h-3.5" fill="none" stroke="currentColor" strokeWidth="1.6" viewBox="0 0 24 24">
                      <polyline points="3 6 5 6 21 6"/><path d="M19 6l-1 14a2 2 0 0 1-2 2H8a2 2 0 0 1-2-2L5 6"/><path d="M10 11v6M14 11v6"/><path d="M9 6V4a1 1 0 0 1 1-1h4a1 1 0 0 1 1 1v2"/>
                    </svg>
                  </button>
                )}
              </div>
            )}
          </div>
        )}

        {/* Saldado: solo mostrar info de fecha y botón eliminar */}
        {p.estado === 'saldado' && (
          <div className="px-4 pb-3 flex items-center justify-between border-t border-gray-800 pt-2">
            <p className="text-xs text-gray-600">
              {p.fecha_devolucion ? `Saldado el ${fmtFecha(p.fecha_devolucion)}` : 'Saldado'}
            </p>
            {canEdit && (
              <button onClick={() => setConfirmPr(p)}
                className="text-gray-700 hover:text-rose-400 transition-colors cursor-pointer p-1">
                <svg className="w-3.5 h-3.5" fill="none" stroke="currentColor" strokeWidth="1.6" viewBox="0 0 24 24">
                  <polyline points="3 6 5 6 21 6"/><path d="M19 6l-1 14a2 2 0 0 1-2 2H8a2 2 0 0 1-2-2L5 6"/><path d="M10 11v6M14 11v6"/><path d="M9 6V4a1 1 0 0 1 1-1h4a1 1 0 0 1 1 1v2"/>
                </svg>
              </button>
            )}
          </div>
        )}
      </div>
    );
  }

  /* ── Render ── */
  return (
    <div className="max-w-3xl mx-auto px-4 sm:px-6 py-8 w-full page-fade">
      <PageHeader
        num="02 / FINANZAS" title="Finanzas" sub="Resumen mensual de ingresos y gastos"
        actions={
          canEdit && (tab === 'movimientos' ? (
            <>
              <Btn variant="ghost" size="sm" onClick={()=>{setShowCats(f=>!f);setShowTx(false);}}><Folder className="w-3.5 h-3.5" /> Categorías</Btn>
              <Btn variant="primary" size="sm" onClick={()=>{setShowTx(f=>!f);setShowCats(false);setErrTx(null);}}>
                {showTx ? 'Cancelar' : <><Plus className="w-3.5 h-3.5" /> Agregar</>}
              </Btn>
            </>
          ) : tab === 'prestamos' ? (
            <Btn variant="primary" size="sm" onClick={()=>{setShowFormPr(f=>!f);setErrPr(null);}}>
              {showFormPr ? 'Cancelar' : '+ Nuevo préstamo'}
            </Btn>
          ) : (
            <Btn variant="primary" size="sm" onClick={()=>{setShowFormCr(f=>!f);setErrCr(null);}}>
              {showFormCr ? 'Cancelar' : '+ Nuevo crédito'}
            </Btn>
          ))
        }
      />

      {/* Tabs */}
      <div className="flex gap-1 bg-gray-900/50 p-1 rounded-xl border border-gray-800 mb-6">
        {[
          { key: 'movimientos', label: 'Movimientos', badge: 0 },
          { key: 'prestamos',   label: 'Préstamos',   badge: prestamosActivos },
          { key: 'creditos',    label: 'Créditos',    badge: creditos.filter(c=>c.estado==='activo' && c.fecha_proximo_pago && diasHasta(c.fecha_proximo_pago)<=5).length },
        ].map(t=>(
          <button key={t.key} onClick={()=>{ setTab(t.key as typeof tab); setSelPr(new Set()); }}
            className={`flex-1 py-2 text-xs font-medium rounded-lg transition-all cursor-pointer flex items-center justify-center gap-1.5 ${tab===t.key?'bg-gray-800 text-gray-100 shadow-sm':'text-gray-600 hover:text-gray-400'}`}>
            {t.label}
            {t.badge > 0 && (
              <span className="inline-flex items-center justify-center w-4 h-4 rounded-full bg-amber-500 text-gray-950 text-[9px] font-bold">{t.badge}</span>
            )}
          </button>
        ))}
      </div>

      {/* ══ TAB MOVIMIENTOS ══ */}
      {tab === 'movimientos' && (
        <>
          {/* Panel categorías */}
          {showCats && (
            <div className="bg-gray-900/70 backdrop-blur-sm border border-gray-800 rounded-xl p-5 mb-6 flex flex-col gap-4">
              <p className="text-xs font-semibold text-gray-400">Categorías</p>
              <div className="flex flex-col gap-1.5">
                {cats.length===0 && <p className="text-xs text-gray-600">Sin categorías todavía.</p>}
                {cats.map(c=>(
                  <div key={c.id} className="flex items-center gap-2.5 bg-gray-800 rounded-lg px-3 py-2">
                    <span className="text-base">{c.emoji??'📌'}</span>
                    <span className="flex-1 text-sm text-gray-200">{c.nombre}</span>
                    <span className={`text-[10px] font-semibold px-2 py-0.5 rounded-full ${c.tipo==='ingreso'?'bg-emerald-950 text-emerald-400':c.tipo==='gasto'?'bg-rose-950 text-rose-400':'bg-gray-700 text-gray-400'}`}>
                      {c.tipo}
                    </span>
                    <Btn variant="danger" size="sm" onClick={()=>setConfirmCat(c)}>✕</Btn>
                  </div>
                ))}
              </div>
              <div className="flex gap-2 flex-wrap items-end">
                <div style={{width:52}}>
                  <Field label="Emoji">
                    <input className={inputCls} value={formCat.emoji} onChange={e=>setFormCat({...formCat,emoji:e.target.value})} style={{textAlign:'center',fontSize:'1rem'}} />
                  </Field>
                </div>
                <div className="flex-1" style={{minWidth:120}}>
                  <Field label="Nombre">
                    <input className={inputCls} value={formCat.nombre} onChange={e=>setFormCat({...formCat,nombre:e.target.value})} onKeyDown={e=>e.key==='Enter'&&crearCat()} />
                  </Field>
                </div>
                <div>
                  <Field label="Tipo">
                    <select className={selectCls} value={formCat.tipo} onChange={e=>setFormCat({...formCat,tipo:e.target.value as typeof formCat.tipo})}>
                      <option value="gasto">Gasto</option>
                      <option value="ingreso">Ingreso</option>
                      <option value="ambos">Ambos</option>
                    </select>
                  </Field>
                </div>
                <Btn variant="primary" size="sm" onClick={crearCat} disabled={guardandoCat}>Agregar</Btn>
              </div>
              {errCat && <p className="text-xs text-rose-400">{errCat}</p>}
            </div>
          )}

          {/* Form nueva transacción */}
          {showTx && (
            <div className="bg-gray-900/70 backdrop-blur-sm border border-gray-800 rounded-xl p-5 mb-6 flex flex-col gap-4 max-w-md">
              <div className="grid grid-cols-2 rounded-lg overflow-hidden border border-gray-700">
                {(['gasto','ingreso'] as TipoTransaccion[]).map(t=>(
                  <button key={t} onClick={()=>setFormTx({...formTx,tipo:t,categoria_id:''})}
                    className={`py-2 text-sm font-medium cursor-pointer transition-colors duration-150 ${formTx.tipo===t?(t==='gasto'?'bg-rose-950 text-rose-400':'bg-emerald-950 text-emerald-400'):'bg-transparent text-gray-500 hover:text-gray-300'}`}>
                    {t==='gasto'?'↑ Gasto':'↓ Ingreso'}
                  </button>
                ))}
              </div>
              <div className="grid grid-cols-2 gap-3">
                <Field label="Monto">
                  <input className={inputCls} type="number" placeholder="0.00" value={formTx.monto} onChange={e=>setFormTx({...formTx,monto:e.target.value})} />
                </Field>
                <Field label="Fecha">
                  <input className={inputCls} type="date" value={formTx.fecha} onChange={e=>setFormTx({...formTx,fecha:e.target.value})} />
                </Field>
              </div>
              <Field label="Categoría">
                <select className={selectCls} value={formTx.categoria_id} onChange={e=>setFormTx({...formTx,categoria_id:e.target.value})}>
                  <option value="">Sin categoría</option>
                  {catsFiltradas.map(c=><option key={c.id} value={c.id}>{c.emoji?c.emoji+' ':''}{c.nombre}</option>)}
                </select>
              </Field>
              <Field label="Descripción (opcional)">
                <input className={inputCls} value={formTx.descripcion} onChange={e=>setFormTx({...formTx,descripcion:e.target.value})} onKeyDown={e=>e.key==='Enter'&&crearTx()} />
              </Field>
              {errTx && <p className="text-xs text-rose-400">{errTx}</p>}
              <Btn variant="primary" onClick={crearTx} disabled={guardandoTx}>{guardandoTx?'Guardando...':'Guardar'}</Btn>
            </div>
          )}

          {/* Toggle mensual / general + navegación */}
          <div className="flex items-center justify-between mb-6 gap-3 flex-wrap">
            {/* Toggle izquierda */}
            <div className="flex gap-1 bg-gray-900/50 p-1 rounded-xl border border-gray-800">
              <button onClick={()=>setModoGeneral(false)}
                className={`px-3 py-1.5 text-xs font-medium rounded-lg transition-all cursor-pointer ${!modoGeneral?'bg-gray-800 text-gray-100':'text-gray-600 hover:text-gray-400'}`}>
                Mensual
              </button>
              <button onClick={()=>setModoGeneral(true)}
                className={`px-3 py-1.5 text-xs font-medium rounded-lg transition-all cursor-pointer ${modoGeneral?'bg-gray-800 text-gray-100':'text-gray-600 hover:text-gray-400'}`}>
                General
              </button>
            </div>

            {/* Navegación mes (solo en modo mensual) */}
            {!modoGeneral ? (
              <div className="flex items-center gap-3">
                <button aria-label="Mes anterior" onClick={mesPrev} className="w-8 h-8 rounded-lg bg-gray-900/80 border border-gray-800 flex items-center justify-center text-gray-400 hover:text-gray-100 cursor-pointer"><ChevronLeft className="w-4 h-4" /></button>
                <span className="flex items-center justify-center gap-2 font-brand text-xl font-semibold text-gray-100 min-w-44">
                  <Calendar className="w-4 h-4 text-gray-500" />{MESES[mes]} {anio}
                </span>
                <button aria-label="Mes siguiente" onClick={mesSig} className="w-8 h-8 rounded-lg bg-gray-900/80 border border-gray-800 flex items-center justify-center text-gray-400 hover:text-gray-100 cursor-pointer"><ChevronRight className="w-4 h-4" /></button>
              </div>
            ) : (
              <span className="font-brand text-xl font-semibold text-gray-100">Todos los movimientos</span>
            )}
          </div>

          {/* Totales */}
          <div className="grid grid-cols-1 sm:grid-cols-3 gap-3 mb-8">
            <TarjetaMonto tono="ingreso" label={modoGeneral ? 'Total ingresos' : 'Ingresos'} monto={ingresos} serie={acumulado(txs, 'ingreso')} />
            <TarjetaMonto tono="gasto"   label={modoGeneral ? 'Total gastos'   : 'Gastos'}   monto={gastos}   serie={acumulado(txs, 'gasto')} />
            <TarjetaMonto tono="balance" label={modoGeneral ? 'Balance total'  : 'Balance'}  monto={balance}
              porcentaje={ingresos > 0 ? (balance / ingresos) * 100 : null} />
          </div>

          {/* Barra de filtros (solo cuando hay datos o está cargando) */}
          {(!cargTx && txs.length > 0) && (
            <div className="flex flex-wrap gap-2 items-center mb-4">
              {/* Filtro tipo */}
              <div className="flex gap-0.5 bg-gray-900/50 p-0.5 rounded-lg border border-gray-800">
                {(['todos','ingreso','gasto'] as const).map(t=>(
                  <button key={t} onClick={()=>setFiltroTipo(t)}
                    className={`px-2.5 py-1 text-[11px] font-medium rounded-md transition-all cursor-pointer ${filtroTipo===t
                      ? t==='ingreso'?'bg-sage-950 text-sage-400'
                      : t==='gasto'?'bg-rose-950 text-rose-400'
                      :'bg-gray-800 text-gray-100'
                      :'text-gray-600 hover:text-gray-400'}`}>
                    {t==='todos'?'Todos':t==='ingreso'?'↓ Ingresos':'↑ Gastos'}
                  </button>
                ))}
              </div>

              {/* Filtro categoría */}
              {cats.length > 0 && (
                <select value={filtroCat} onChange={e=>setFiltroCat(e.target.value)}
                  className="text-[11px] bg-gray-900/50 border border-gray-800 rounded-lg px-2.5 py-1.5 text-gray-400 cursor-pointer outline-none focus:border-gray-600">
                  <option value="">Todas las categorías</option>
                  {cats.map(c=><option key={c.id} value={c.id}>{c.emoji??''} {c.nombre}</option>)}
                </select>
              )}

              {/* Agrupación */}
              <div className="flex items-center gap-1.5 ml-auto">
                <span className="text-[10px] text-gray-600 uppercase tracking-wider">Agrupar</span>
                <div className="flex gap-0.5 bg-gray-900/50 p-0.5 rounded-lg border border-gray-800">
                  {([['fecha','Fecha',Calendar],['categoria','Cat.',Folder],['tipo','Tipo',ArrowUpDown]] as const).map(([k,l,Ico])=>(
                    <button key={k} onClick={()=>setAgrupacion(k)}
                      className={`flex items-center gap-1 px-2.5 py-1 text-[11px] font-medium rounded-md transition-all cursor-pointer ${agrupacion===k?'bg-gray-800 text-gray-100':'text-gray-600 hover:text-gray-400'}`}>
                      <Ico className="w-3 h-3" /> {l}
                    </button>
                  ))}
                </div>
              </div>

              {/* Limpiar filtros */}
              {(filtroTipo!=='todos'||filtroCat) && (
                <button onClick={()=>{setFiltroTipo('todos');setFiltroCat('');}}
                  className="text-[11px] text-gray-600 hover:text-gray-300 transition-colors cursor-pointer underline">
                  Limpiar
                </button>
              )}
            </div>
          )}

          {/* Contador de resultados */}
          {!cargTx && txsFiltradas.length > 0 && (filtroTipo!=='todos'||filtroCat) && (
            <p className="text-[11px] text-gray-600 mb-3">{txsFiltradas.length} de {txs.length} movimientos</p>
          )}
          {modoGeneral && !cargTx && txs.length >= 300 && (
            <p className="text-[11px] text-amber-700 mb-3">Mostrando los últimos 300 movimientos en modo General.</p>
          )}

          {/* Skeleton de carga */}
          {cargTx && (
            <div className="flex flex-col gap-4">
              {[3,2,2].map((rows,gi)=>(
                <div key={gi} className="bg-gray-900/70 border border-gray-800 rounded-xl overflow-hidden">
                  <Skeleton className="h-2.5 w-24 mx-4 mt-3 mb-2" />
                  {Array.from({length:rows}).map((_,i)=>(
                    <div key={i} className={`flex items-center gap-3 px-4 py-3 ${i<rows-1?'border-b border-gray-800':''}`}>
                      <Skeleton className="w-8 h-8 rounded-full shrink-0" />
                      <div className="flex-1 flex flex-col gap-1.5">
                        <Skeleton className="h-3 w-28" />
                        <Skeleton className="h-2 w-16" />
                      </div>
                      <Skeleton className="h-3 w-16" />
                    </div>
                  ))}
                </div>
              ))}
            </div>
          )}

          {/* Lista de transacciones agrupadas */}
          {!cargTx && txs.length===0 && <EmptyState message={modoGeneral ? 'Sin movimientos registrados.' : `Sin movimientos en ${MESES[mes]}.`} />}
          {!cargTx && txs.length>0 && txsFiltradas.length===0 && <EmptyState message="Ningún movimiento coincide con los filtros." />}
          {!cargTx && grupos.map(grupo=>(
            <div key={grupo.key} className="mb-4">
              <div className="flex items-center gap-2 mb-2">
                <p className="text-[10px] font-semibold tracking-widest uppercase text-gray-500">{grupo.label}</p>
                {grupo.totalNum !== undefined && (
                  <span className={`text-[10px] font-semibold ${grupo.key==='gasto'||grupo.totalNum<0?'text-rose-400':'text-sage-400'}`}>
                    {grupo.totalNum>=0?'+':''}{fmt(grupo.totalNum)}
                  </span>
                )}
                {agrupacion !== 'fecha' && (
                  <span className="text-[10px] text-gray-600 ml-auto">{grupo.items.length} mov.</span>
                )}
              </div>
              <div className="flex flex-col gap-2">
                {grupo.items.map(tx=>{
                  const cat=tx.categorias_finanzas;
                  const esI=tx.tipo==='ingreso';
                  return (
                    <div key={tx.id} onClick={()=>setTxDetalle(tx)} className="flex items-center gap-3 px-4 py-3 bg-gray-900/80 backdrop-blur-sm border border-gray-800 hover:border-gray-700 rounded-xl transition-colors cursor-pointer">
                      <div className="w-8 h-8 rounded-full bg-gray-800 border border-gray-700 flex items-center justify-center text-base text-gray-300 shrink-0">
                        {cat?.emoji ?? (esI ? <ArrowDown className="w-4 h-4" /> : <ArrowUp className="w-4 h-4" />)}
                      </div>
                      <div className="flex-1 min-w-0">
                        <div className="text-sm font-semibold text-gray-100">{cat?.nombre??'Sin categoría'}</div>
                        {tx.descripcion && <div className="text-xs text-gray-500 truncate">{tx.descripcion}</div>}
                        {agrupacion !== 'fecha' && (
                          <div className="text-[10px] text-gray-600">{fmtFecha(tx.fecha)}</div>
                        )}
                      </div>
                      <div className={`text-sm font-semibold shrink-0 tabular-nums ${esI?'text-sage-400':'text-rose-400'}`}>
                        {esI?'+':'-'} ${fmt(+tx.monto)}
                      </div>
                      {canEdit && (
                        <button aria-label="Eliminar movimiento" onClick={e=>{e.stopPropagation();setConfirmTx(tx);}}
                          className="w-7 h-7 flex items-center justify-center rounded-lg bg-gray-800/60 border border-gray-800 text-gray-500 hover:text-rose-400 hover:border-rose-900 transition-colors cursor-pointer shrink-0">
                          <Trash2 className="w-3.5 h-3.5" />
                        </button>
                      )}
                    </div>
                  );
                })}
              </div>
            </div>
          ))}
        </>
      )}

      {/* ══ TAB PRÉSTAMOS ══ */}
      {tab === 'prestamos' && (
        <>
          {/* Form nuevo préstamo */}
          <Modal open={showFormPr} titulo="Nuevo préstamo" onClose={() => setShowFormPr(false)}>
              {/* Toggle tipo */}
              <div className="grid grid-cols-2 rounded-lg overflow-hidden border border-gray-700">
                {(['prestado','recibido'] as TipoPrestamo[]).map(t=>(
                  <button key={t} onClick={()=>setFormPr({...formPr,tipo:t})}
                    className={`py-2.5 text-sm font-medium cursor-pointer transition-colors duration-150 leading-tight ${formPr.tipo===t?(t==='prestado'?'bg-emerald-950 text-emerald-400':'bg-rose-950 text-rose-400'):'bg-transparent text-gray-500 hover:text-gray-300'}`}>
                    {t==='prestado'?'🤝 Yo presté':'💳 Me prestaron'}
                  </button>
                ))}
              </div>
              <p className="text-xs text-gray-600 -mt-2">
                {formPr.tipo==='prestado'
                  ? 'Le presté dinero a alguien → descuenta de mi balance hasta que me lo devuelvan.'
                  : 'Me prestaron dinero → suma a mi balance hasta que yo lo pague.'}
              </p>
              <Field label="Persona">
                <input className={inputCls} placeholder="Nombre de quien presta o pide" value={formPr.persona} onChange={e=>setFormPr({...formPr,persona:e.target.value})} autoFocus />
              </Field>
              {sugeridos.length > 0 && (
                <div className="flex flex-col gap-1.5 -mt-2">
                  <span className="text-[11px] text-gray-500">{formPr.persona.trim() ? 'Coincidencias' : 'Personas de antes'}</span>
                  <div className="flex flex-wrap gap-1.5 max-h-24 overflow-y-auto">
                    {sugeridos.map(s => (
                      <button key={s.nombre} type="button" onClick={()=>setFormPr({...formPr,persona:s.nombre})}
                        className="text-xs rounded-full border border-gray-700 bg-gray-800/60 px-3 py-1 text-gray-200 hover:border-emerald-700 cursor-pointer">
                        {s.nombre}
                        {s.teDebe > 0 && <span className="ml-1.5 text-rose-400 tabular-nums">te debe ${s.teDebe.toLocaleString('es-CO')}</span>}
                        {s.debes > 0 && <span className="ml-1.5 text-amber-400 tabular-nums">le debes ${s.debes.toLocaleString('es-CO')}</span>}
                      </button>
                    ))}
                  </div>
                </div>
              )}
              <div className="grid grid-cols-2 gap-3">
                <Field label="Monto">
                  <input className={inputCls} type="number" placeholder="0.00" value={formPr.monto} onChange={e=>setFormPr({...formPr,monto:e.target.value})} />
                </Field>
                <Field label="Fecha">
                  <input className={inputCls} type="date" value={formPr.fecha} onChange={e=>setFormPr({...formPr,fecha:e.target.value})} />
                </Field>
              </div>
              <Field label="Descripción (opcional)">
                <input className={inputCls} placeholder="Ej. Para el viaje, gastos de comida..." value={formPr.descripcion} onChange={e=>setFormPr({...formPr,descripcion:e.target.value})} onKeyDown={e=>e.key==='Enter'&&crearPrestamo()} />
              </Field>
              {errPr && <p className="text-xs text-rose-400">{errPr}</p>}
              <Btn variant="primary" onClick={crearPrestamo} disabled={guardandoPr}>{guardandoPr?'Guardando...':'Registrar préstamo'}</Btn>
          </Modal>

          {/* Stat tiles de préstamos */}
          {!cargPr && (
            <div className="grid grid-cols-2 gap-3 mb-8">
              <StatTile label="🤝 Por cobrar" value={porCobrar > 0 ? `$${fmt(porCobrar)}` : '$0'} />
              <StatTile label="💳 Por pagar"  value={porPagar  > 0 ? `$${fmt(porPagar)}`  : '$0'} />
            </div>
          )}

          {cargPr && (
            <div className="flex flex-col gap-3">
              {[1,2].map(i=>(
                <div key={i} className="bg-gray-900/70 border border-gray-800 rounded-xl p-4 flex items-start gap-3">
                  <Skeleton className="w-9 h-9 rounded-full shrink-0" />
                  <div className="flex-1 flex flex-col gap-2">
                    <Skeleton className="h-3 w-32" />
                    <Skeleton className="h-2.5 w-20" />
                  </div>
                  <Skeleton className="h-4 w-20" />
                </div>
              ))}
            </div>
          )}

          {!cargPr && prestamos.length === 0 && (
            <EmptyState message="No hay préstamos registrados." />
          )}

          {/* Presté */}
          {historial.length > 0 && (
            <div className="flex justify-end mb-3">
              <Btn variant="ghost" size="sm" type="button" aria-pressed={verSaldados} onClick={alternarSaldados}>
                {verSaldados ? 'Ocultar saldados' : 'Ver saldados'} ({historial.length})
              </Btn>
            </div>
          )}

          {prestadosPendientes.length + recibidosPendientes.length > 0 && (
            <h2 className="flex items-center gap-2 text-lg font-bold text-gray-50 mb-4">
              <span className="w-2.5 h-2.5 rounded-full bg-amber-400" /> En curso
              <span className="text-xs font-semibold text-gray-500">{prestadosPendientes.length + recibidosPendientes.length}</span>
            </h2>
          )}

          {prestadosPendientes.length > 0 && (
            <div className="mb-6">
              <p className="text-[10px] font-semibold tracking-widest uppercase text-gray-500 mb-3">🤝 Presté — por cobrar</p>
              <div className="flex flex-col gap-3">
                {prestadosPendientes.map(p=><FilaPrestamo key={p.id} p={p} color="emerald" />)}
              </div>
            </div>
          )}

          {/* Me prestaron */}
          {recibidosPendientes.length > 0 && (
            <div className="mb-6">
              <p className="text-[10px] font-semibold tracking-widest uppercase text-gray-500 mb-3">💳 Me prestaron — por pagar</p>
              <div className="flex flex-col gap-3">
                {recibidosPendientes.map(p=><FilaPrestamo key={p.id} p={p} color="rose" />)}
              </div>
            </div>
          )}

          {/* Historial saldados */}
          {verSaldados && historial.length > 0 && (
            <section className="mt-12 rounded-2xl border border-sage-900 bg-sage-950/40 p-3 sm:p-4">
              <h2 className="flex items-center gap-2 text-lg font-bold text-sage-400">
                ✓ Saldados <span className="text-xs font-semibold text-gray-500">{historial.length}</span>
              </h2>
                <div className="flex flex-col gap-3 mt-4 opacity-70">
                {historial.map(p=>(
                  <FilaPrestamo key={p.id} p={p} color={p.tipo==='prestado'?'emerald':'rose'} />
                ))}
                </div>
            </section>
          )}

          {/* Barra de selección */}
          {selPr.size > 0 && (() => {
            const sel = prestamos.filter(p => selPr.has(p.id));
            const totalPendiente = sel.reduce((s, p) => s + (+p.monto - +p.monto_devuelto), 0);
            const totalMonto     = sel.reduce((s, p) => s + +p.monto, 0);
            const cobrar  = sel.filter(p => p.tipo === 'prestado').reduce((s, p) => s + (+p.monto - +p.monto_devuelto), 0);
            const pagar   = sel.filter(p => p.tipo === 'recibido').reduce((s, p) => s + (+p.monto - +p.monto_devuelto), 0);
            return (
              <div className="sticky bottom-4 mt-6 bg-gray-950/95 backdrop-blur border border-gray-700 rounded-2xl p-4 flex items-center justify-between gap-4 flex-wrap shadow-xl">
                <div className="flex items-center gap-4 flex-wrap">
                  <span className="text-xs text-gray-400">{selPr.size} préstamo{selPr.size !== 1 ? 's' : ''} seleccionado{selPr.size !== 1 ? 's' : ''}</span>
                  <div className="flex items-center gap-3 flex-wrap">
                    <div>
                      <span className="text-[10px] text-gray-600 uppercase tracking-wider block">Total monto</span>
                      <span className="text-sm font-semibold text-gray-100">${fmt(totalMonto)}</span>
                    </div>
                    <div className="w-px h-8 bg-gray-800" />
                    <div>
                      <span className="text-[10px] text-gray-600 uppercase tracking-wider block">Pendiente total</span>
                      <span className="text-sm font-semibold text-gray-100">${fmt(totalPendiente)}</span>
                    </div>
                    {cobrar > 0 && (
                      <>
                        <div className="w-px h-8 bg-gray-800" />
                        <div>
                          <span className="text-[10px] text-gray-600 uppercase tracking-wider block">Por cobrar</span>
                          <span className="text-sm font-semibold text-emerald-400">${fmt(cobrar)}</span>
                        </div>
                      </>
                    )}
                    {pagar > 0 && (
                      <>
                        <div className="w-px h-8 bg-gray-800" />
                        <div>
                          <span className="text-[10px] text-gray-600 uppercase tracking-wider block">Por pagar</span>
                          <span className="text-sm font-semibold text-rose-400">${fmt(pagar)}</span>
                        </div>
                      </>
                    )}
                  </div>
                </div>
                <button onClick={() => setSelPr(new Set())}
                  className="text-xs text-gray-500 hover:text-gray-300 transition-colors cursor-pointer">
                  Limpiar
                </button>
              </div>
            );
          })()}
        </>
      )}

      {/* ══ TAB CRÉDITOS ══ */}
      {tab === 'creditos' && (
        <>
          {/* Formulario nuevo crédito */}
          {showFormCr && (
            <div className="bg-gray-900/70 backdrop-blur-sm border border-gray-800 rounded-xl p-5 mb-6 flex flex-col gap-4 max-w-md">
              <div className="grid grid-cols-2 gap-3">
                <Field label="Nombre / apodo">
                  <input className={inputCls} placeholder="Ej. Crédito carro" value={formCr.nombre} onChange={e=>setFormCr({...formCr,nombre:e.target.value})} autoFocus />
                </Field>
                <Field label="Entidad (opcional)">
                  <input className={inputCls} placeholder="Banco, financiera..." value={formCr.entidad} onChange={e=>setFormCr({...formCr,entidad:e.target.value})} />
                </Field>
              </div>
              <Field label="Tipo">
                <select className={selectCls} value={formCr.tipo} onChange={e=>setFormCr({...formCr,tipo:e.target.value as TipoCredito})}>
                  {(Object.entries(TIPO_CREDITO_LABEL) as [TipoCredito,string][]).map(([k,v])=>(
                    <option key={k} value={k}>{v}</option>
                  ))}
                </select>
              </Field>
              <div className="grid grid-cols-3 gap-3">
                <Field label="Monto total">
                  <input className={inputCls} type="number" placeholder="0.00" value={formCr.monto_total}
                    onChange={e=>{
                      const mt=e.target.value;
                      const cuota = mt && formCr.cuotas_total && +formCr.cuotas_total>0
                        ? String((+mt / +formCr.cuotas_total).toFixed(2)) : formCr.monto_cuota;
                      setFormCr({...formCr, monto_total:mt, monto_cuota:cuota});
                    }} />
                </Field>
                <Field label="Nº cuotas">
                  <input className={inputCls} type="number" placeholder="12" value={formCr.cuotas_total}
                    onChange={e=>{
                      const nc=e.target.value;
                      const cuota = nc && +nc>0 && formCr.monto_total
                        ? String((+formCr.monto_total / +nc).toFixed(2)) : formCr.monto_cuota;
                      setFormCr({...formCr, cuotas_total:nc, monto_cuota:cuota});
                    }} />
                </Field>
                <Field label="Valor cuota">
                  <input className={inputCls} type="number" placeholder="0.00" value={formCr.monto_cuota}
                    onChange={e=>setFormCr({...formCr,monto_cuota:e.target.value})} />
                </Field>
              </div>
              <div className="grid grid-cols-2 gap-3">
                <Field label="Tasa interés % anual (opcional)">
                  <input className={inputCls} type="number" placeholder="12.5" value={formCr.tasa_interes} onChange={e=>setFormCr({...formCr,tasa_interes:e.target.value})} />
                </Field>
                <Field label="Fecha inicio">
                  <input className={inputCls} type="date" value={formCr.fecha_inicio} onChange={e=>setFormCr({...formCr,fecha_inicio:e.target.value})} />
                </Field>
              </div>
              <Field label="Primer pago (se auto-calcula si no lo llenas)">
                <input className={inputCls} type="date" value={formCr.fecha_proximo_pago} onChange={e=>setFormCr({...formCr,fecha_proximo_pago:e.target.value})} />
              </Field>
              <Field label="Descripción (opcional)">
                <input className={inputCls} placeholder="Ej. Para compra de equipo..." value={formCr.descripcion} onChange={e=>setFormCr({...formCr,descripcion:e.target.value})} />
              </Field>
              {errCr && <p className="text-xs text-rose-400">{errCr}</p>}
              <Btn variant="primary" onClick={crearCredito} disabled={guardandoCr}>{guardandoCr?'Guardando...':'Registrar crédito'}</Btn>
            </div>
          )}

          {cargCr && (
            <div className="flex flex-col gap-3">
              {[1,2].map(i=>(
                <div key={i} className="bg-gray-900/70 border border-gray-800 rounded-xl p-4 flex flex-col gap-3">
                  <div className="flex items-start gap-3">
                    <Skeleton className="w-9 h-9 rounded-full shrink-0" />
                    <div className="flex-1 flex flex-col gap-2">
                      <Skeleton className="h-3 w-36" />
                      <Skeleton className="h-2.5 w-24" />
                    </div>
                    <Skeleton className="h-4 w-20" />
                  </div>
                  <Skeleton className="h-1.5 rounded-full w-full" />
                </div>
              ))}
            </div>
          )}
          {!cargCr && creditos.length === 0 && <EmptyState message="No hay créditos registrados." />}

          {/* Activos */}
          {creditos.filter(c=>c.estado==='activo').length > 0 && (
            <div className="mb-6 flex flex-col gap-3">
              <p className="text-[10px] font-semibold tracking-widest uppercase text-gray-500">Activos</p>
              {creditos.filter(c=>c.estado==='activo').map(cr=>{
                const pct = Math.round((cr.cuotas_pagadas / cr.cuotas_total) * 100);
                const pendienteCuotas = cr.cuotas_total - cr.cuotas_pagadas;
                const dias = cr.fecha_proximo_pago ? diasHasta(cr.fecha_proximo_pago) : null;
                const vencido  = dias !== null && dias < 0;
                const urgente  = dias !== null && dias >= 0 && dias <= 5;
                const pagando  = pagandoCr === cr.id;

                return (
                  <div key={cr.id} className={`card-lift bg-gray-900/70 backdrop-blur-sm border rounded-xl overflow-hidden ${vencido?'border-rose-900':urgente?'border-amber-900/70':'border-gray-800'}`}>
                    <div className="px-4 pt-4 pb-3 flex items-start gap-3">
                      <div className={`w-9 h-9 rounded-full flex items-center justify-center text-base shrink-0 ${vencido?'bg-rose-950/60 border border-rose-900':urgente?'bg-amber-950/60 border border-amber-900':'bg-gray-800 border border-gray-700'}`}>
                        {cr.tipo==='tarjeta'?'💳':cr.tipo==='hipoteca'?'🏠':cr.tipo==='vehiculo'?'🚗':'🏦'}
                      </div>
                      <div className="flex-1 min-w-0">
                        <div className="flex items-center gap-2 flex-wrap">
                          <span className="text-sm font-semibold text-gray-100">{cr.nombre}</span>
                          {cr.entidad&&<span className="text-[10px] text-gray-600 border border-gray-700 rounded px-1.5 py-0.5">{cr.entidad}</span>}
                          {vencido && <span className="text-[10px] font-semibold px-2 py-0.5 rounded-full bg-rose-950 text-rose-400 border border-rose-900">⚠ Vencida</span>}
                          {urgente && !vencido && <span className="text-[10px] font-semibold px-2 py-0.5 rounded-full bg-amber-950 text-amber-400 border border-amber-900">Vence en {dias}d</span>}
                        </div>
                        {cr.descripcion&&<p className="text-xs text-gray-500 mt-0.5">{cr.descripcion}</p>}
                        <div className="flex items-center gap-3 mt-1 flex-wrap">
                          <span className="text-[11px] text-gray-500">
                            Cuota ${fmt(+cr.monto_cuota)} · {pendienteCuotas} restante{pendienteCuotas!==1?'s':''}
                          </span>
                          {cr.tasa_interes&&<span className="text-[11px] text-gray-600">{cr.tasa_interes}% anual</span>}
                          {cr.fecha_proximo_pago&&(
                            <span className={`text-[11px] font-medium ${vencido?'text-rose-400':urgente?'text-amber-400':'text-gray-500'}`}>
                              Próximo: {fmtFecha(cr.fecha_proximo_pago)}
                            </span>
                          )}
                        </div>
                      </div>
                      <div className="text-right shrink-0">
                        <div className="text-sm font-semibold text-gray-200">${fmt(+cr.monto_total)}</div>
                        <div className="text-[11px] text-gray-500">Pendiente: ${fmt(+cr.monto_cuota * pendienteCuotas)}</div>
                      </div>
                    </div>

                    {/* Barra de progreso */}
                    <div className="px-4 pb-2">
                      <div className="flex items-center justify-between mb-1">
                        <span className="text-[10px] text-gray-600">{cr.cuotas_pagadas}/{cr.cuotas_total} cuotas</span>
                        <span className="text-[10px] text-gray-600">{pct}%</span>
                      </div>
                      <div className="h-1.5 bg-gray-800 rounded-full overflow-hidden">
                        <div className={`h-full rounded-full transition-all ${vencido?'bg-rose-500':urgente?'bg-amber-500':'bg-emerald-500'}`} style={{width:`${pct}%`}} />
                      </div>
                    </div>

                    {/* Pagar cuota */}
                    {canEdit && (
                      <div className="px-4 pb-3 border-t border-gray-800 pt-3">
                        {pagando ? (
                          <div className="flex items-center gap-3 flex-wrap">
                            <Field label="Fecha de pago">
                              <input className={inputCls} type="date" value={fechaPagoCr} onChange={e=>setFechaPagoCr(e.target.value)} />
                            </Field>
                            <div className="flex gap-2 items-end">
                              <Btn variant="primary" size="sm" onClick={()=>registrarPago(cr)} disabled={guardandoPago}>
                                {guardandoPago?'Guardando...':'Confirmar pago'}
                              </Btn>
                              <Btn variant="text" size="sm" onClick={()=>{setPagandoCr(null);setFechaPagoCr(hoyIso());}}>Cancelar</Btn>
                            </div>
                          </div>
                        ) : (
                          <div className="flex items-center gap-2">
                            <Btn variant={vencido||urgente?'primary':'ghost'} size="sm" onClick={()=>setPagandoCr(cr.id)}>
                              {vencido?'⚠ Pagar cuota vencida':urgente?'⏰ Pagar cuota pronto':'+ Registrar pago'}
                            </Btn>
                            <button onClick={()=>setConfirmCr(cr)}
                              className="ml-auto text-gray-700 hover:text-rose-400 transition-colors cursor-pointer p-1">
                              <svg className="w-3.5 h-3.5" fill="none" stroke="currentColor" strokeWidth="1.6" viewBox="0 0 24 24">
                                <polyline points="3 6 5 6 21 6"/><path d="M19 6l-1 14a2 2 0 0 1-2 2H8a2 2 0 0 1-2-2L5 6"/><path d="M10 11v6M14 11v6"/><path d="M9 6V4a1 1 0 0 1 1-1h4a1 1 0 0 1 1 1v2"/>
                              </svg>
                            </button>
                          </div>
                        )}
                      </div>
                    )}
                  </div>
                );
              })}
            </div>
          )}

          {/* Pagados */}
          {creditos.filter(c=>c.estado==='pagado').length > 0 && (
            <div>
              <p className="text-[10px] font-semibold tracking-widest uppercase text-gray-500 mb-3">✓ Saldados</p>
              <div className="flex flex-col gap-2">
                {creditos.filter(c=>c.estado==='pagado').map(cr=>(
                  <div key={cr.id} className="flex items-center gap-3 bg-gray-900/60 border border-gray-800 rounded-xl px-4 py-3">
                    <div className="text-base">{cr.tipo==='tarjeta'?'💳':cr.tipo==='hipoteca'?'🏠':cr.tipo==='vehiculo'?'🚗':'🏦'}</div>
                    <div className="flex-1 min-w-0">
                      <p className="text-sm font-semibold text-gray-300">{cr.nombre}</p>
                      <p className="text-xs text-gray-600">{cr.cuotas_total} cuotas · ${fmt(+cr.monto_total)}</p>
                    </div>
                    <span className="text-[10px] font-semibold px-2 py-0.5 rounded-full bg-emerald-950/50 text-emerald-400 border border-emerald-900">Saldado</span>
                    {canEdit && <button onClick={()=>setConfirmCr(cr)} className="text-gray-700 hover:text-rose-400 transition-colors cursor-pointer p-1">
                      <svg className="w-3.5 h-3.5" fill="none" stroke="currentColor" strokeWidth="1.6" viewBox="0 0 24 24">
                        <polyline points="3 6 5 6 21 6"/><path d="M19 6l-1 14a2 2 0 0 1-2 2H8a2 2 0 0 1-2-2L5 6"/><path d="M10 11v6M14 11v6"/><path d="M9 6V4a1 1 0 0 1 1-1h4a1 1 0 0 1 1 1v2"/>
                      </svg>
                    </button>}
                  </div>
                ))}
              </div>
            </div>
          )}
        </>
      )}

      {/* Modal detalle transacción */}
      <Dialog.Root open={!!txDetalle} onOpenChange={o=>{ if(!o) setTxDetalle(null); }}>
        <Dialog.Portal>
          <Dialog.Overlay className="dialog-overlay fixed inset-0 z-50 bg-gray-950/80 backdrop-blur-sm" />
          <Dialog.Content className="dialog-content fixed z-50 left-1/2 top-1/2 -translate-x-1/2 -translate-y-1/2 w-full max-w-sm bg-gray-900 border border-gray-800 rounded-2xl p-6 shadow-2xl focus:outline-none">
            {txDetalle && (() => {
              const cat  = txDetalle.categorias_finanzas;
              const esI  = txDetalle.tipo === 'ingreso';
              return (
                <>
                  <div className="flex items-start justify-between gap-3 mb-5">
                    <div className="flex items-center gap-3">
                      <div className="w-10 h-10 rounded-full bg-gray-800 flex items-center justify-center text-xl shrink-0">
                        {cat?.emoji ?? (esI ? '↓' : '↑')}
                      </div>
                      <div>
                        <p className="text-sm font-semibold text-gray-100">{cat?.nombre ?? 'Sin categoría'}</p>
                        <p className="text-[11px] text-gray-500 mt-0.5">{fmtFecha(txDetalle.fecha)}</p>
                      </div>
                    </div>
                    <Dialog.Close className="text-gray-600 hover:text-gray-300 transition-colors cursor-pointer p-1 shrink-0">
                      <Icon.X className="w-4 h-4" />
                    </Dialog.Close>
                  </div>

                  <div className={`text-2xl font-serif font-semibold mb-5 ${esI ? 'text-emerald-400' : 'text-rose-400'}`}>
                    {esI ? '+' : '-'}${fmt(+txDetalle.monto)}
                  </div>

                  {txDetalle.descripcion ? (
                    <div className="bg-gray-800/60 border border-gray-700 rounded-xl px-4 py-3">
                      <p className="text-[10px] font-semibold tracking-widest uppercase text-gray-600 mb-1.5">Descripción</p>
                      <p className="text-sm text-gray-200 leading-relaxed whitespace-pre-wrap">{txDetalle.descripcion}</p>
                    </div>
                  ) : (
                    <p className="text-sm text-gray-600 italic">Sin descripción.</p>
                  )}

                  {canEdit && (
                    <div className="mt-5 pt-4 border-t border-gray-800 flex justify-end">
                      <button
                        onClick={() => { setConfirmTx(txDetalle); setTxDetalle(null); }}
                        className="flex items-center gap-1.5 text-xs text-gray-600 hover:text-rose-400 transition-colors cursor-pointer"
                      >
                        <Icon.Trash className="w-3.5 h-3.5" /> Eliminar
                      </button>
                    </div>
                  )}
                </>
              );
            })()}
          </Dialog.Content>
        </Dialog.Portal>
      </Dialog.Root>

      {/* Dialogs de confirmación */}
      <ConfirmDialog
        open={!!confirmTx}
        title="Eliminar transacción"
        message="Se eliminará esta transacción permanentemente."
        onConfirm={eliminarTx}
        onCancel={()=>setConfirmTx(null)}
      />
      <ConfirmDialog
        open={!!confirmPr}
        title={`Eliminar préstamo de ${confirmPr?.persona}`}
        message="Se eliminará el registro del préstamo. Las transacciones asociadas en el historial de movimientos NO se eliminan."
        onConfirm={eliminarPrestamo}
        onCancel={()=>setConfirmPr(null)}
      />
      <ConfirmDialog
        open={!!confirmCr}
        title={`Eliminar crédito "${confirmCr?.nombre}"`}
        message="Se eliminará el crédito permanentemente. Los movimientos ya registrados en el historial NO se eliminan."
        onConfirm={eliminarCredito}
        onCancel={()=>setConfirmCr(null)}
      />
      <ConfirmDialog
        open={!!confirmCat}
        title={`Eliminar categoría "${confirmCat?.nombre}"`}
        message="Se eliminará la categoría permanentemente."
        onConfirm={eliminarCat}
        onCancel={()=>setConfirmCat(null)}
      />
    </div>
  );
}
