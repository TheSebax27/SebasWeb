import { useEffect, useState } from 'react';
import { supabase } from '../supabaseClient';
import { useAuth } from '../context/AuthContext';
import type { ActivoInversion, Operacion, TipoOperacion } from '../types';
import { calcularPosiciones, clavePar, type Posicion } from '../lib/inversiones';
import { fechaLocal } from '../lib/utils';
import { Radar } from '../components/Radar';
import { Cambio } from '../components/Cambio';
import { SIN_PRECIO, type Vivo } from '../lib/mercado';
import { useMercado } from '../lib/serie';
import { Alertas } from '../components/Alertas';
import { leerMargen } from '../components/Grafico';
import { PageHeader, Btn, Field, Badge, EmptyState, ConfirmDialog, Skeleton, inputCls, selectCls } from '../components/UI';

const ACTIVOS = ['USD', 'USDC', 'EUR', 'EURC', 'GBP'];
const MONEDAS = ['COP', 'MXN', 'ARS', 'BRL', 'USD'];

const formNuevo = () => ({
  tipo: 'compra' as TipoOperacion, activo: 'USDC', moneda: 'COP',
  cantidad: '', precio: '', comision: '', plataforma: 'ARQ', motivo: '', fecha: fechaLocal(),
});

const num = (n: number, dec = 2) => n.toLocaleString('es', { maximumFractionDigits: dec });
const conSigno = (n: number, dec = 2) => `${n > 0 ? '+' : ''}${num(n, dec)}`;
const color = (n: number) => (n > 0 ? 'text-sage-400' : n < 0 ? 'text-rose-400' : 'text-gray-400');
const positivoONull = (v: string) => (parseFloat(v) > 0 ? parseFloat(v) : null);

// Las monedas estables se miran junto a su moneda de referencia.
const EQUIVALE: Record<string, string> = { USDC: 'USD', EURC: 'EUR' };
const base = (activo: string) => EQUIVALE[activo] ?? activo;

const PESTANAS = [['ahora', 'Ahora'], ['operaciones', 'Mis operaciones'], ['convertidor', 'Convertidor'], ['analisis', 'Análisis']] as const;
type Pestana = (typeof PESTANAS)[number][0];

/** Precio de venta estimado: el mercado en vivo menos la mitad de tu diferencia compra/venta de ARQ.
    Sin precio en vivo usa el último que anotaste. */
function precioDeVenta(vivo: Vivo, par: string, datos?: ActivoInversion) {
  const venta = datos?.precio_venta != null ? Number(datos.precio_venta) : null;
  const compra = datos?.precio_compra != null ? Number(datos.precio_compra) : null;
  const conMargen = venta !== null && compra !== null && compra >= venta;
  if (vivo.precio === null) return venta;
  return vivo.precio * (conMargen ? 2 * venta / (compra + venta) : leerMargen(par).venta);
}

function Dato({ label, valor, cls = 'text-gray-100' }: { label: string; valor: string; cls?: string }) {
  return (
    <div>
      <div className={`text-sm font-semibold tabular-nums ${cls}`}>{valor}</div>
      <div className="text-[10px] font-semibold tracking-wider uppercase text-gray-600 mt-1">{label}</div>
    </div>
  );
}

/* ── Tarjeta de posición ────────────────────────────────── */
function TarjetaPosicion({ pos, datos, vivo, peso, canEdit, onGuardado }: {
  pos: Posicion; datos?: ActivoInversion; vivo: Vivo; peso: number | null; canEdit: boolean; onGuardado: () => void;
}) {
  const inicial = () => ({
    precio_venta: datos?.precio_venta?.toString() ?? '',
    precio_compra: datos?.precio_compra?.toString() ?? '',
    objetivo: datos?.objetivo?.toString() ?? '',
    limite: datos?.limite?.toString() ?? '',
  });
  const [abierto, setAbierto] = useState(false);
  const [f, setF] = useState(inicial);
  const [simular, setSimular] = useState('');
  const [meta, setMeta] = useState('2');
  const [guardando, setGuardando] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const promedio = pos.cantidad > 0 ? pos.costo / pos.cantidad : null;
  const venta = datos?.precio_venta != null ? Number(datos.precio_venta) : null;
  const compra = datos?.precio_compra != null ? Number(datos.precio_compra) : null;
  const estimado = precioDeVenta(vivo, clavePar(pos.activo, pos.moneda), datos);
  const sinRealizar = estimado !== null && pos.cantidad > 0 ? pos.cantidad * estimado - pos.costo : null;
  const sim = positivoONull(simular);

  async function guardar() {
    setGuardando(true); setError(null);
    const { error } = await supabase.from('inversiones_activos').upsert({
      activo: pos.activo, moneda: pos.moneda,
      precio_venta: positivoONull(f.precio_venta), precio_compra: positivoONull(f.precio_compra),
      objetivo: positivoONull(f.objetivo), limite: positivoONull(f.limite),
      actualizado_en: new Date().toISOString(),
    }, { onConflict: 'usuario_id,activo,moneda' });
    setGuardando(false);
    if (error) { setError(error.message); return; }
    onGuardado();
  }

  const campo = (clave: keyof ReturnType<typeof inicial>, label: string) => (
    <Field label={label}>
      <input className={inputCls} type="number" step="any" min="0" value={f[clave]} disabled={!canEdit}
        onChange={e => setF({ ...f, [clave]: e.target.value })} />
    </Field>
  );

  return (
    <div className="bg-gray-900/70 backdrop-blur-sm border border-gray-800 rounded-xl p-5 flex flex-col gap-4">
      <div className="flex justify-between items-start gap-3 flex-wrap">
        <div>
          <div className="font-serif text-xl text-gray-50">{num(pos.cantidad, 8)} {pos.activo}</div>
          <div className="text-xs text-gray-500 mt-1">
            en {pos.moneda}{peso !== null && ` · ${num(peso, 0)}% de lo invertido en ${pos.moneda}`}
          </div>
        </div>
        <div className="flex gap-1.5 flex-wrap">
          {estimado !== null && datos?.objetivo != null && estimado >= Number(datos.objetivo) && pos.cantidad > 0 &&
            <Badge variant="success">Llegó a tu objetivo</Badge>}
          {estimado !== null && datos?.limite != null && estimado <= Number(datos.limite) && pos.cantidad > 0 &&
            <Badge variant="error">Tocó tu límite de pérdida</Badge>}
          {pos.inconsistente && <Badge variant="warning">Ventas sin compra suficiente</Badge>}
        </div>
      </div>

      <div className="grid grid-cols-2 sm:grid-cols-4 gap-4">
        <Dato label="Costo promedio" valor={promedio === null ? '—' : num(promedio, 4)} />
        <Dato label="Invertido" valor={num(pos.costo)} />
        <Dato label={vivo.precio !== null && !vivo.error ? "Si vendes ahora" : "Si vendes (sin conexión)"} valor={sinRealizar === null ? '—' : conSigno(sinRealizar)} cls={color(sinRealizar ?? 0)} />
        <Dato label="Ya realizado" valor={conSigno(pos.realizado)} cls={color(pos.realizado)} />
      </div>

      {promedio !== null && (
        <div className="rounded-lg border border-emerald-900 bg-emerald-950/30 p-4 flex flex-col gap-2">
          <div className="text-[10px] font-semibold tracking-[0.16em] uppercase text-gray-400">Precio mínimo para vender sin perder</div>
          <div className="text-2xl font-bold text-gray-50 tabular-nums">{num(promedio, 2)} {pos.moneda}</div>
          {estimado !== null && (
            <p className={`text-xs ${estimado >= promedio ? 'text-sage-400' : 'text-rose-400'}`}>
              Hoy venderías cerca de {num(estimado)}: {estimado >= promedio
                ? `ya estás ${num((estimado / promedio - 1) * 100)}% por encima.`
                : `falta que suba ${num((promedio / estimado - 1) * 100)}%.`}
            </p>
          )}
          <label className="flex items-center gap-2 flex-wrap text-xs text-gray-400">
            Para ganar
            <input type="number" step="any" min="0" value={meta} onChange={e => setMeta(e.target.value)} aria-label="Ganancia deseada en porcentaje"
              className="w-16 bg-gray-950/60 border border-gray-700 rounded-md px-2 py-1 text-gray-100" />
            % vende a <strong className="text-gray-100 tabular-nums">{num(promedio * (1 + (parseFloat(meta) || 0) / 100), 2)}</strong>
          </label>
          <p className="text-[11px] text-gray-500">Es el precio de venta que debe mostrar ARQ. Si la venta cobra comisión aparte, súmala.</p>
        </div>
      )}

      <button onClick={() => { if (!abierto) setF(inicial()); setAbierto(a => !a); }}
        className="self-start text-xs text-emerald-400 hover:text-emerald-300 cursor-pointer">
        {abierto ? 'Ocultar detalles' : 'Precios, reglas y simulador'}
      </button>

      {abierto && (
        <div className="flex flex-col gap-4 page-fade">
          <div className="grid grid-cols-2 gap-3">
            {campo('precio_venta', 'Precio si vendes (ARQ)')}
            {campo('precio_compra', 'Precio si compras (ARQ)')}
            {campo('objetivo', 'Vender con ganancia en')}
            {campo('limite', 'Cortar pérdida en')}
          </div>
          {error && <p className="text-xs text-rose-400">{error}</p>}
          {canEdit && <Btn variant="primary" size="sm" className="self-start" onClick={guardar} disabled={guardando}>{guardando ? 'Guardando...' : 'Guardar'}</Btn>}

          {pos.cantidad > 0 && (
            <Field label={`Simular: ¿y si vendo todo a...? (${pos.moneda})`}>
              <input className={inputCls} type="number" step="any" min="0" value={simular} onChange={e => setSimular(e.target.value)} />
              {sim !== null && (
                <p className={`text-xs ${color(sim * pos.cantidad - pos.costo)}`}>
                  Resultado: {conSigno(sim * pos.cantidad - pos.costo)} {pos.moneda} ({conSigno((sim * pos.cantidad / pos.costo - 1) * 100)}%)
                </p>
              )}
            </Field>
          )}

        </div>
      )}
    </div>
  );
}

/* ── Página ─────────────────────────────────────────────── */
export function Inversiones() {
  const { puedeEditar } = useAuth();
  const canEdit = puedeEditar('inversiones');
  const [ops, setOps] = useState<Operacion[]>([]);
  const [activos, setActivos] = useState<ActivoInversion[]>([]);
  const [cargando, setCargando] = useState(true);
  const [errorCarga, setErrorCarga] = useState<string | null>(null);
  const [mostrarForm, setMostrar] = useState(false);
  const [form, setForm] = useState(formNuevo);
  const [guardando, setGuardando] = useState(false);
  const [errorForm, setErrorForm] = useState<string | null>(null);
  const [borrar, setBorrar] = useState<Operacion | null>(null);
  const [pestana, setPestana] = useState<Pestana>('ahora');

  async function cargar() {
    try {
      const [o, a] = await Promise.all([
        supabase.from('inversiones_operaciones').select('*').order('fecha', { ascending: false }).order('creado_en', { ascending: false }),
        supabase.from('inversiones_activos').select('*'),
      ]);
      setErrorCarga(o.error?.message ?? a.error?.message ?? null);
      setOps((o.data as Operacion[]) ?? []);
      setActivos((a.data as ActivoInversion[]) ?? []);
    } finally {
      setCargando(false);
    }
  }
  useEffect(() => { cargar(); }, []);

  const posiciones = calcularPosiciones(ops);
  const agrupadas = calcularPosiciones(ops.map(o => ({ ...o, activo: base(o.activo) })));
  const datosDe = (p: Posicion) => activos.find(a => clavePar(a.activo, a.moneda) === clavePar(p.activo, p.moneda));
  // Los totales nunca mezclan monedas distintas.
  const monedas = [...new Set(posiciones.map(p => p.moneda))];
  const vivos = useMercado(posiciones.filter(p => p.cantidad > 0).map(p => clavePar(p.activo, p.moneda)));
  const vivoDe = (p: Posicion) => vivos[clavePar(p.activo, p.moneda)] ?? SIN_PRECIO;
  const ventaDe = (p: Posicion) => precioDeVenta(vivoDe(p), clavePar(p.activo, p.moneda), datosDe(p));

  const disponible = posiciones.find(p => p.activo === form.activo && p.moneda === form.moneda)?.cantidad ?? 0;
  const total = (parseFloat(form.cantidad) || 0) * (parseFloat(form.precio) || 0)
    + (form.tipo === 'compra' ? 1 : -1) * (parseFloat(form.comision) || 0);

  async function guardar() {
    const cantidad = parseFloat(form.cantidad);
    const precio = parseFloat(form.precio);
    const comision = form.comision ? parseFloat(form.comision) : 0;
    if (!(cantidad > 0) || !(precio > 0) || !(comision >= 0)) { setErrorForm('Revisa cantidad, precio y comisión'); return; }
    if (form.activo === form.moneda) { setErrorForm('El activo y la moneda deben ser distintos'); return; }
    if (!form.fecha || form.fecha > fechaLocal()) { setErrorForm('La fecha no puede ser futura'); return; }

    const nueva: Operacion = {
      id: '', tipo: form.tipo, activo: form.activo, moneda: form.moneda, cantidad, precio, comision,
      plataforma: form.plataforma.trim() || null, motivo: form.motivo.trim() || null,
      fecha: form.fecha, creado_en: new Date().toISOString(),
    };
    // Recalcula con la venta incluida: cubre también ventas con fecha anterior a la compra.
    if (nueva.tipo === 'venta' && calcularPosiciones([...ops, nueva]).some(p => p.inconsistente && p.activo === nueva.activo && p.moneda === nueva.moneda)) {
      setErrorForm(`No tenías suficiente ${form.activo} en esa fecha (hoy tienes ${num(disponible, 8)})`); return;
    }

    setGuardando(true); setErrorForm(null);
    const { id: _id, creado_en: _creado, ...fila } = nueva;
    const { error } = await supabase.from('inversiones_operaciones').insert(fila);
    setGuardando(false);
    if (error) { setErrorForm(error.message); return; }
    setForm(formNuevo()); setMostrar(false); cargar();
  }

  async function eliminar() {
    if (!borrar) return;
    const { error } = await supabase.from('inversiones_operaciones').delete().eq('id', borrar.id);
    setBorrar(null);
    if (error) setErrorCarga(error.message);
    else cargar();
  }

  return (
    <div className="max-w-3xl mx-auto px-4 sm:px-6 py-8 w-full page-fade">
      <PageHeader num="08 / INVERSIONES" title="Inversiones" sub="Señales en vivo, tus operaciones y conversión de divisas"
        actions={canEdit && <Btn variant="primary" size="sm" onClick={() => { setPestana('operaciones'); setMostrar(m => pestana !== 'operaciones' || !m); setForm(formNuevo()); setErrorForm(null); }}>{mostrarForm && pestana === 'operaciones' ? 'Cancelar' : '+ Operación'}</Btn>}
      />

      {errorCarga && <p className="text-xs text-rose-400 mb-6">No se pudo completar: {errorCarga}</p>}

      <div role="tablist" className="flex gap-1 p-1 mb-6 rounded-xl bg-gray-900/70 border border-gray-800 overflow-x-auto scrollbar-none">
        {PESTANAS.map(([k, label]) => (
          <button key={k} role="tab" aria-selected={pestana === k} onClick={() => setPestana(k)}
            className={`flex-1 whitespace-nowrap rounded-lg px-3 py-2 text-xs font-semibold cursor-pointer transition-colors ${pestana === k ? 'bg-emerald-500 text-gray-50' : 'text-gray-400 hover:text-gray-100'}`}>
            {label}
          </button>
        ))}
      </div>

      {pestana === 'convertidor' && <Cambio />}

      {/* Se mantiene montado para no perder la divisa elegida al cambiar de pestaña */}
      <div className={pestana === 'ahora' || pestana === 'analisis' ? '' : 'hidden'}>
        <Radar activos={ACTIVOS} monedas={MONEDAS} vista={pestana === 'analisis' ? 'analisis' : 'ahora'}
          operacionesDe={(activo, moneda) => ops
            .filter(o => base(o.activo) === base(activo) && o.moneda === moneda)
            .map(o => ({ fecha: o.fecha, tipo: o.tipo, precio: Number(o.precio) }))}
          posicionDe={(activo, moneda) => {
            const p = agrupadas.find(x => x.activo === base(activo) && x.moneda === moneda);
            if (!p) return null;
            const d = activos.find(x => base(x.activo) === base(activo) && x.moneda === moneda);
            return {
              cantidad: p.cantidad, costo: p.costo,
              objetivo: d?.objetivo != null ? Number(d.objetivo) : null,
              limite: d?.limite != null ? Number(d.limite) : null,
            };
          }} />
      </div>

      {pestana === 'ahora' && <Alertas activos={ACTIVOS} monedas={MONEDAS} />}

      {pestana === 'operaciones' && (
        <>
      {mostrarForm && (
        <div className="bg-gray-900/70 backdrop-blur-sm border border-gray-800 rounded-xl p-5 mb-6 flex flex-col gap-4">
          <div className="grid grid-cols-2 sm:grid-cols-3 gap-3">
            <Field label="Operación">
              <select className={selectCls} value={form.tipo} onChange={e => setForm({ ...form, tipo: e.target.value as TipoOperacion })}>
                <option value="compra">Compra</option>
                <option value="venta">Venta</option>
              </select>
            </Field>
            <Field label="Divisa">
              <select className={selectCls} value={form.activo} onChange={e => setForm({ ...form, activo: e.target.value })}>
                {ACTIVOS.map(a => <option key={a}>{a}</option>)}
              </select>
            </Field>
            <Field label="Pagas / cobras en">
              <select className={selectCls} value={form.moneda} onChange={e => setForm({ ...form, moneda: e.target.value })}>
                {MONEDAS.map(m => <option key={m}>{m}</option>)}
              </select>
            </Field>
            <Field label={`Cantidad (${form.activo})`}>
              <input className={inputCls} type="number" step="any" min="0" value={form.cantidad} onChange={e => setForm({ ...form, cantidad: e.target.value })} />
            </Field>
            <Field label={`Precio por 1 ${form.activo}`}>
              <input className={inputCls} type="number" step="any" min="0" value={form.precio} onChange={e => setForm({ ...form, precio: e.target.value })} />
            </Field>
            <Field label={`Comisión (${form.moneda})`}>
              <input className={inputCls} type="number" step="any" min="0" placeholder="0" value={form.comision} onChange={e => setForm({ ...form, comision: e.target.value })} />
            </Field>
            <Field label="Fecha">
              <input className={inputCls} type="date" max={fechaLocal()} value={form.fecha} onChange={e => setForm({ ...form, fecha: e.target.value })} />
            </Field>
            <Field label="Plataforma">
              <input className={inputCls} value={form.plataforma} onChange={e => setForm({ ...form, plataforma: e.target.value })} />
            </Field>
          </div>
          <Field label="¿Por qué haces esta operación?">
            <input className={inputCls} placeholder="Ej. bajó a mi precio de entrada" value={form.motivo} onChange={e => setForm({ ...form, motivo: e.target.value })} />
          </Field>
          <p className="text-xs text-gray-500">
            {form.tipo === 'compra' ? 'Total a pagar' : 'Recibes'}: {num(total)} {form.moneda}
            {form.tipo === 'venta' && ` · Disponible: ${num(disponible, 8)} ${form.activo}`}
          </p>
          {errorForm && <p className="text-xs text-rose-400">{errorForm}</p>}
          <Btn variant="primary" onClick={guardar} disabled={guardando}>{guardando ? 'Guardando...' : 'Registrar'}</Btn>
        </div>
      )}

      {cargando && (
        <div className="flex flex-col gap-3">
          {Array.from({ length: 3 }).map((_, i) => <Skeleton key={i} className="border border-gray-800 h-32" />)}
        </div>
      )}

      {!cargando && ops.length === 0 && !errorCarga && <EmptyState message="Todavía no hay operaciones. Registra tu primera compra." />}

      {!cargando && monedas.map(moneda => {
        const grupo = posiciones.filter(p => p.moneda === moneda);
        const invertido = grupo.reduce((s, p) => s + p.costo, 0);
        const realizado = grupo.reduce((s, p) => s + p.realizado, 0);
        const abiertas = grupo.filter(p => p.cantidad > 0);
        const conPrecio = abiertas.filter(p => ventaDe(p) !== null);
        // Solo se muestra el total si todas las posiciones abiertas tienen precio.
        const sinRealizar = abiertas.length > 0 && conPrecio.length === abiertas.length
          ? abiertas.reduce((s, p) => s + p.cantidad * ventaDe(p)! - p.costo, 0)
          : null;
        return (
          <section key={moneda} className="mb-8">
            <div className="grid grid-cols-2 sm:grid-cols-4 gap-4 bg-gray-900/60 border border-gray-800/70 rounded-xl p-4 mb-3">
              <Dato label={`Invertido (${moneda})`} valor={num(invertido)} />
              <Dato label="Sin realizar" valor={sinRealizar === null ? '—' : conSigno(sinRealizar)} cls={color(sinRealizar ?? 0)} />
              <Dato label="Realizado" valor={conSigno(realizado)} cls={color(realizado)} />
              <Dato label="Comisiones" valor={num(grupo.reduce((s, p) => s + p.comisiones, 0))} />
            </div>
            <div className="flex flex-col gap-3">
              {grupo.map(p => (
                <TarjetaPosicion key={clavePar(p.activo, p.moneda)} pos={p} datos={datosDe(p)} vivo={vivoDe(p)} canEdit={canEdit} onGuardado={cargar}
                  peso={invertido > 0 && p.cantidad > 0 ? (p.costo / invertido) * 100 : null} />
              ))}
            </div>
          </section>
        );
      })}

      {!cargando && ops.length > 0 && (
        <section>
          <h2 className="text-[10px] font-semibold tracking-[0.18em] uppercase text-gray-500 mb-3">Historial</h2>
          <div className="flex flex-col gap-2">
            {ops.map(op => (
              <div key={op.id} className="flex items-center gap-3 bg-gray-900/60 border border-gray-800/70 rounded-xl px-4 py-3">
                <Badge variant={op.tipo === 'compra' ? 'neutral' : 'accent'}>{op.tipo === 'compra' ? 'Compra' : 'Venta'}</Badge>
                <div className="flex-1 min-w-0">
                  <div className="text-sm text-gray-200 tabular-nums">{num(Number(op.cantidad), 8)} {op.activo} a {num(Number(op.precio), 4)} {op.moneda}</div>
                  <div className="text-xs text-gray-600 truncate">
                    {new Date(op.fecha + 'T12:00:00').toLocaleDateString('es', { day: 'numeric', month: 'short', year: 'numeric' })}
                    {op.plataforma && ` · ${op.plataforma}`}{op.motivo && ` · ${op.motivo}`}
                  </div>
                </div>
                {canEdit && <Btn variant="danger" size="sm" aria-label="Eliminar operación" onClick={() => setBorrar(op)}>✕</Btn>}
              </div>
            ))}
          </div>
        </section>
      )}

        </>
      )}

      <p className="mt-8 text-[11px] text-gray-600 leading-relaxed">
        Esta página calcula y ordena tu información; no es asesoría financiera. Los impuestos no están incluidos.
      </p>

      <ConfirmDialog
        open={!!borrar}
        title="Eliminar operación"
        message="Se borrará del historial y se recalcularán tus resultados."
        onConfirm={eliminar}
        onCancel={() => setBorrar(null)}
      />
    </div>
  );
}
