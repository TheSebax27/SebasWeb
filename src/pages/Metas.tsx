import { useEffect, useState } from 'react';
import { supabase } from '../supabaseClient';
import { useAuth } from '../context/AuthContext';
import { useAlCambiar, avisarCambio } from '../lib/cambios';
import { BadgeCheck, Bike, Check, Dumbbell, Folder, IdCard, Map as MapIcon, PiggyBank, Plus, Snowflake, Target, Undo2, X, type LucideIcon } from 'lucide-react';
import { Meta } from '../types';
import { PageHeader, Btn, Field, EmptyState, ConfirmDialog, Skeleton, inputCls, textareaCls } from '../components/UI';

type Filtro = 'activas' | 'completadas' | 'todas';
const FORM0 = { titulo: '', descripcion: '', valor_meta: '', fecha_limite: '' };

/** Icono y color según palabras del título (las metas no tienen categoría). */
const ESTILOS = [
  { palabras: /moto/,               icono: Bike,      caja: 'bg-orange-950 border-orange-900 text-orange-400', borde: 'border-orange-950 from-orange-950/40' },
  { palabras: /nieve|esqu/,         icono: Snowflake, caja: 'bg-sky-950 border-sky-900 text-sky-400',          borde: 'border-sky-950 from-sky-950/30' },
  { palabras: /pasaporte|visa|licencia/, icono: IdCard, caja: 'bg-violet-950 border-violet-900 text-violet-400', borde: 'border-violet-950 from-violet-950/30' },
  { palabras: /conocer|viaj|españa|europa/, icono: MapIcon, caja: 'bg-pink-950 border-pink-900 text-pink-400', borde: 'border-pink-950 from-pink-950/30' },
  { palabras: /ahorr|comprar|dinero|deuda/, icono: PiggyBank, caja: 'bg-amber-950 border-amber-900 text-amber-400', borde: 'border-amber-950 from-amber-950/30' },
  { palabras: /gym|peso|correr|entren/, icono: Dumbbell, caja: 'bg-teal-950 border-teal-900 text-teal-400',    borde: 'border-teal-950 from-teal-950/30' },
];
const ESTILO_BASE = { icono: Target, caja: 'bg-rose-950 border-rose-900 text-rose-400', borde: 'border-rose-950 from-rose-950/40' };
const estiloDe = (titulo: string) => ESTILOS.find(e => e.palabras.test(titulo.toLowerCase())) ?? ESTILO_BASE;

function Resumen({ label, valor, icono: Ico, caja, numero, color, chip, chipCls = '' }: {
  label: string; valor: number; icono: LucideIcon; caja: string; numero: string; color: string; chip?: string; chipCls?: string;
}) {
  return (
    <div className={`rounded-xl border p-4 ${caja}`}>
      <div className="flex justify-between items-start">
        <span className={`text-2xl font-bold leading-none tabular-nums ${numero}`}>{valor}</span>
        <Ico className={`w-5 h-5 ${color}`} />
      </div>
      <div className="flex justify-between items-center gap-2 mt-2 flex-wrap min-h-5">
        <span className="text-[10px] font-semibold tracking-wider uppercase text-gray-500">{label}</span>
        {chip && <span className={`text-[9px] font-semibold px-2 py-0.5 rounded-full ${chipCls}`}>{chip}</span>}
      </div>
    </div>
  );
}

export function Metas() {
  const { puedeEditar } = useAuth();
  const canEdit = puedeEditar('metas');
  const [metas, setMetas]         = useState<Meta[]>([]);
  const [cargando, setCargando]   = useState(true);
  const [filtro, setFiltro]       = useState<Filtro>('activas');
  const [mostrarForm, setMostrar] = useState(false);
  const [form, setForm]           = useState(FORM0);
  const [guardando, setGuardando] = useState(false);
  const [errorForm, setErrorForm] = useState<string|null>(null);
  const [progreso, setProgreso]   = useState<Record<string,string>>({});
  const [confirmMeta, setConfirmMeta] = useState<Meta|null>(null);

  async function cargar() {
    try {
      const { data } = await supabase.from('metas').select('*').order('creado_en',{ascending:false});
      setMetas((data as Meta[]) ?? []);
    } finally {
      setCargando(false);
    }
  }
  useEffect(() => { cargar(); }, []);
  useAlCambiar('metas', cargar);

  const filtradas = metas.filter(m=>filtro==='activas'?!m.completada:filtro==='completadas'?m.completada:true);
  const completadas = metas.filter(m => m.completada).length;
  const activas = metas.length - completadas;

  async function guardar() {
    if(!form.titulo.trim()){setErrorForm('El título es obligatorio');return;}
    setGuardando(true); setErrorForm(null);
    const { error } = await supabase.from('metas').insert({
      titulo:form.titulo.trim(), descripcion:form.descripcion.trim()||null,
      valor_meta:form.valor_meta?parseFloat(form.valor_meta):null, fecha_limite:form.fecha_limite||null,
    });
    setGuardando(false);
    if(error){setErrorForm(error.message);return;}
    setForm(FORM0); setMostrar(false); cargar();
  }

  async function actualizarProgreso(meta: Meta) {
    const v=parseFloat(progreso[meta.id]??'');
    if(isNaN(v)||v<=0)return;
    const nuevo=meta.valor_actual+v;
    const { error } = await supabase.from('metas').update({valor_actual:nuevo}).eq('id',meta.id);
    if(!error){ avisarCambio('metas'); setMetas(p=>p.map(m=>m.id===meta.id?{...m,valor_actual:nuevo}:m)); setProgreso(p=>({...p,[meta.id]:''})); }
  }

  async function toggleCompletada(meta: Meta) {
    const n=!meta.completada;
    await supabase.from('metas').update({completada:n}).eq('id',meta.id);
    avisarCambio('metas');
    setMetas(p=>p.map(m=>m.id===meta.id?{...m,completada:n}:m));
  }

  async function eliminar() {
    if(!confirmMeta) return;
    await supabase.from('metas').delete().eq('id',confirmMeta.id);
    avisarCambio('metas');
    setMetas(p=>p.filter(m=>m.id!==confirmMeta.id));
    setConfirmMeta(null);
  }

  function diasRestantes(fecha: string) {
    const diff=Math.ceil((new Date(fecha).getTime()-Date.now())/86400000);
    if(diff<0) return { texto:`Venció hace ${Math.abs(diff)}d`, cls:'text-rose-400' };
    if(diff===0) return { texto:'Vence hoy', cls:'text-amber-400' };
    if(diff<=7) return { texto:`${diff}d restantes`, cls:'text-amber-400' };
    return { texto:`${diff}d restantes`, cls:'text-gray-500' };
  }

  return (
    <div className="max-w-3xl mx-auto px-4 sm:px-6 py-8 w-full page-fade">
      <PageHeader num="03 / METAS" title="Metas" sub="Objetivos y seguimiento de avance"
        actions={canEdit && <Btn variant="primary" size="sm" onClick={()=>{setMostrar(f=>!f);setErrorForm(null);}}>{mostrarForm?'Cancelar':<><Plus className="w-3.5 h-3.5" /> Nueva meta</>}</Btn>}
      />

      <div className="grid grid-cols-3 gap-3 mb-8">
        <Resumen label="Activas" valor={activas} icono={Target} caja="border-rose-900 bg-rose-950/40" numero="text-gray-50" color="text-orange-400"
          chip={activas > 0 ? 'En curso' : undefined} chipCls="bg-orange-950 text-orange-400" />
        <Resumen label="Completadas" valor={completadas} icono={BadgeCheck} caja="border-sage-900 bg-sage-950/70" numero="text-sage-400" color="text-sage-400"
          chip={metas.length ? `${Math.floor((completadas / metas.length) * 100)}% completado` : undefined} chipCls="bg-sage-950 text-sage-400" />
        <Resumen label="Total" valor={metas.length} icono={Folder} caja="border-gray-800 bg-gray-900/80" numero="text-gray-50" color="text-gray-400" />
      </div>

      {mostrarForm && (
        <div className="bg-gray-900/70 backdrop-blur-sm border border-gray-800 rounded-xl p-5 mb-6 flex flex-col gap-4 max-w-lg">
          <Field label="Título">
            <input className={inputCls} placeholder="¿Qué quieres lograr?" value={form.titulo} onChange={e=>setForm({...form,titulo:e.target.value})} />
          </Field>
          <Field label="Descripción (opcional)">
            <textarea className={textareaCls} rows={2} value={form.descripcion} onChange={e=>setForm({...form,descripcion:e.target.value})} />
          </Field>
          <div className="grid grid-cols-2 gap-3">
            <Field label="Valor objetivo (opcional)">
              <input className={inputCls} type="number" placeholder="Ej. 5000" value={form.valor_meta} onChange={e=>setForm({...form,valor_meta:e.target.value})} />
            </Field>
            <Field label="Fecha límite (opcional)">
              <input className={inputCls} type="date" value={form.fecha_limite} onChange={e=>setForm({...form,fecha_limite:e.target.value})} />
            </Field>
          </div>
          {errorForm && <p className="text-xs text-rose-400">{errorForm}</p>}
          <Btn variant="primary" onClick={guardar} disabled={guardando}>{guardando?'Guardando...':'Crear meta'}</Btn>
        </div>
      )}

      {/* Filtros */}
      <div className="flex gap-2 flex-wrap mb-6">
        {(['activas','completadas','todas'] as Filtro[]).map(f=>(
          <button key={f} onClick={()=>setFiltro(f)}
            className={`text-xs px-4 py-2 rounded-full border cursor-pointer transition-all duration-150 font-medium ${filtro===f?'bg-emerald-500 border-emerald-500 text-gray-50 shadow-[0_0_16px_-4px_rgb(var(--acento)/0.8)]':'bg-transparent border-gray-700 text-gray-500 hover:border-gray-600 hover:text-gray-300'}`}>
            {f.charAt(0).toUpperCase()+f.slice(1)}
          </button>
        ))}
      </div>

      {cargando && (
        <div className="flex flex-col gap-3">
          {Array.from({ length: 4 }).map((_, i) => (
            <Skeleton key={i} className="border border-gray-800 h-24" />
          ))}
        </div>
      )}
      {!cargando && filtradas.length===0 && <EmptyState message={`No hay metas ${filtro==='todas'?'':filtro} todavía.`} />}

      <div className={`flex flex-col gap-3 ${cargando ? 'hidden' : ''}`}>
        {filtradas.map(meta=>{
          const { icono: Ico, caja, borde } = estiloDe(meta.titulo);
          const pct = meta.completada ? 100 : meta.valor_meta ? Math.min(100, Math.round((meta.valor_actual / meta.valor_meta) * 100)) : 0;
          const plazo = meta.fecha_limite && !meta.completada ? diasRestantes(meta.fecha_limite) : null;
          return (
          <div key={meta.id} className={`card-lift rounded-xl border bg-gradient-to-r via-gray-900/80 to-gray-900/80 p-4 ${borde} ${meta.completada?'opacity-70':''}`}>
            <div className="flex items-center gap-3">
              <span className={`w-9 h-9 rounded-full border flex items-center justify-center shrink-0 ${caja}`}><Ico className="w-4 h-4" /></span>
              <div className="flex-1 min-w-0">
                <div className={`text-sm font-semibold ${meta.completada?'text-gray-500 line-through':'text-gray-100'}`}>{meta.titulo}</div>
                <div className="flex items-center gap-2 mt-1 flex-wrap">
                  <span className="text-[10px] px-1.5 py-0.5 rounded-md bg-gray-800/80 text-gray-400">
                    {meta.completada ? 'Completada' : meta.valor_meta ? `${pct}%` : 'Pendiente'}
                  </span>
                  {plazo && <span className={`text-[10px] ${plazo.cls}`}>{plazo.texto}</span>}
                  {meta.fecha_limite && !meta.completada && <span className="text-[10px] text-gray-500">vence {new Date(meta.fecha_limite+'T12:00:00').toLocaleDateString('es',{day:'numeric',month:'long'})}</span>}
                  {meta.completada && meta.valor_meta!=null && <span className="text-[10px] text-gray-500 tabular-nums">{meta.valor_actual.toLocaleString('es')} / {meta.valor_meta.toLocaleString('es')}</span>}
                  <span className="w-16 h-1 rounded-full bg-gray-800 overflow-hidden" aria-hidden="true">
                    <span className="block h-full progress-fill bg-gray-400" style={{ width: `${pct}%` }} />
                  </span>
                </div>
              </div>
              {canEdit && (
                <div className="flex items-center gap-2 shrink-0">
                  <button aria-label={meta.completada?'Reabrir meta':'Completar meta'} onClick={()=>toggleCompletada(meta)}
                    className="w-7 h-7 rounded-lg border border-gray-700 bg-gray-800/80 flex items-center justify-center text-gray-200 hover:text-sage-400 hover:border-sage-900 cursor-pointer">
                    {meta.completada ? <Undo2 className="w-3.5 h-3.5" /> : <Check className="w-3.5 h-3.5" />}
                  </button>
                  <button aria-label="Eliminar meta" onClick={()=>setConfirmMeta(meta)}
                    className="w-7 h-7 rounded-lg border border-gray-800 bg-gray-800/40 flex items-center justify-center text-gray-500 hover:text-rose-400 hover:border-rose-900 cursor-pointer">
                    <X className="w-3.5 h-3.5" />
                  </button>
                </div>
              )}
            </div>

            {meta.descripcion && <p className="mt-2 pl-12 text-xs text-gray-500">{meta.descripcion}</p>}

            {meta.valor_meta!=null && !meta.completada && (
              <div className="mt-2 pl-12 flex items-center gap-2 flex-wrap">
                <span className="text-xs text-gray-500 tabular-nums">{meta.valor_actual.toLocaleString('es')} / {meta.valor_meta.toLocaleString('es')}</span>
                {canEdit && (
                  <div className="flex gap-2 ml-auto">
                    <input type="number" placeholder="Sumar..." className={inputCls} style={{width:110}}
                      value={progreso[meta.id]??''} onChange={e=>setProgreso({...progreso,[meta.id]:e.target.value})}
                      onKeyDown={e=>e.key==='Enter'&&actualizarProgreso(meta)} />
                    <Btn variant="ghost" size="sm" onClick={()=>actualizarProgreso(meta)}>+ Sumar</Btn>
                  </div>
                )}
              </div>
            )}
          </div>
          );
        })}
      </div>

      <ConfirmDialog
        open={!!confirmMeta}
        title={`Eliminar meta "${confirmMeta?.titulo}"`}
        message="Se eliminará esta meta permanentemente."
        onConfirm={eliminar}
        onCancel={()=>setConfirmMeta(null)}
      />
    </div>
  );
}
