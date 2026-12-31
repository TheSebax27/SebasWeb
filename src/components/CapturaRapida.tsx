import { useEffect, useRef, useState } from 'react';
import * as Dialog from '@radix-ui/react-dialog';
import { Check, Plus, X } from 'lucide-react';
import { supabase } from '../supabaseClient';
import { useAuth } from '../context/AuthContext';
import { avisarCambio } from '../lib/cambios';
import { fechaLocal } from '../lib/utils';
import { CategoriaFinanzas, Meta } from '../types';
import { Btn, Field, inputCls, selectCls, textareaCls } from './UI';

type Modo = 'gasto' | 'ingreso' | 'nota' | 'meta';

const COLOR_NOTA = '#FEF9C3';

const FORM0 = { monto: '', categoria_id: '', descripcion: '', titulo: '', contenido: '', meta_id: '', avance: '' };

export function CapturaRapida() {
  const { puedeEditar, tieneAcceso } = useAuth();
  const permitido = (s: 'finanzas' | 'notas' | 'metas') => tieneAcceso(s) && puedeEditar(s);

  const modos: { valor: Modo; label: string }[] = [
    ...(permitido('finanzas') ? [{ valor: 'gasto' as Modo, label: 'Gasto' }, { valor: 'ingreso' as Modo, label: 'Ingreso' }] : []),
    ...(permitido('notas') ? [{ valor: 'nota' as Modo, label: 'Nota' }] : []),
    ...(permitido('metas') ? [{ valor: 'meta' as Modo, label: 'Meta' }] : []),
  ];

  const [abierto, setAbierto]     = useState(false);
  const [elegido, setElegido]     = useState<Modo | null>(null);
  const [form, setForm]           = useState(FORM0);
  const [cats, setCats]           = useState<CategoriaFinanzas[]>([]);
  const [metas, setMetas]         = useState<Meta[]>([]);
  const [guardando, setGuardando] = useState(false);
  const [error, setError]         = useState<string | null>(null);
  const [aviso, setAviso]         = useState<string | null>(null);
  const timer = useRef<number>();

  const modo = elegido ?? modos[0]?.valor;
  const hayModos = modos.length > 0;

  /* Atajo "n" para abrir, salvo que se esté escribiendo o haya otro diálogo. */
  useEffect(() => {
    if (!hayModos) return;
    function tecla(e: KeyboardEvent) {
      if (e.key.toLowerCase() !== 'n' || e.ctrlKey || e.metaKey || e.altKey || e.repeat) return;
      const t = e.target as HTMLElement;
      if (t.closest('input, textarea, select, [contenteditable="true"], [role="dialog"]')) return;
      e.preventDefault();
      setAbierto(true);
    }
    window.addEventListener('keydown', tecla);
    return () => window.removeEventListener('keydown', tecla);
  }, [hayModos]);

  useEffect(() => () => window.clearTimeout(timer.current), []);

  useEffect(() => {
    if (!abierto) return;
    setError(null);
    if (permitido('finanzas')) {
      supabase.from('categorias_finanzas').select('*').order('nombre')
        .then(({ data }) => setCats((data as CategoriaFinanzas[]) ?? []));
    }
    if (permitido('metas')) {
      supabase.from('metas').select('*').eq('completada', false).not('valor_meta', 'is', null)
        .order('creado_en', { ascending: false })
        .then(({ data }) => setMetas((data as Meta[]) ?? []));
    }
  }, [abierto]);

  if (!hayModos) return null;

  function confirmar(texto: string) {
    setAviso(texto);
    window.clearTimeout(timer.current);
    timer.current = window.setTimeout(() => setAviso(null), 2800);
  }

  async function guardar(e: React.FormEvent) {
    e.preventDefault();
    if (guardando) return;
    setError(null);

    if (modo === 'gasto' || modo === 'ingreso') {
      const monto = parseFloat(form.monto);
      if (!(monto > 0)) { setError('El monto debe ser mayor a 0'); return; }
      setGuardando(true);
      const { error } = await supabase.from('transacciones').insert({
        tipo: modo, categoria_id: form.categoria_id || null, monto,
        descripcion: form.descripcion.trim() || null, fecha: fechaLocal(),
      });
      terminar(error, 'transacciones', modo === 'gasto' ? 'Gasto registrado' : 'Ingreso registrado');
    } else if (modo === 'nota') {
      if (!form.titulo.trim() && !form.contenido.trim()) { setError('Escribe algo en la nota'); return; }
      setGuardando(true);
      const { error } = await supabase.from('notas').insert({
        titulo: form.titulo.trim() || 'Sin título', contenido: form.contenido.trim() || null, color: COLOR_NOTA,
      });
      terminar(error, 'notas', 'Nota guardada');
    } else {
      const meta = metas.find(m => m.id === form.meta_id);
      const avance = parseFloat(form.avance);
      if (!meta) { setError('Elige una meta'); return; }
      if (!(avance > 0)) { setError('El avance debe ser mayor a 0'); return; }
      setGuardando(true);
      const { error } = await supabase.from('metas')
        .update({ valor_actual: Number(meta.valor_actual) + avance }).eq('id', meta.id);
      terminar(error, 'metas', 'Avance sumado');
    }
  }

  function terminar(err: { message: string } | null, tabla: 'transacciones' | 'notas' | 'metas', texto: string) {
    setGuardando(false);
    if (err) { setError(err.message); return; }
    setForm(FORM0);
    setAbierto(false);
    avisarCambio(tabla);
    confirmar(texto);
  }

  const catsDelTipo = cats.filter(c => c.tipo === modo || c.tipo === 'ambos');

  return (
    <>
      <button
        type="button"
        onClick={() => setAbierto(true)}
        aria-label="Captura rápida"
        title="Captura rápida (N)"
        className="fixed bottom-5 right-5 z-30 w-12 h-12 rounded-full bg-emerald-500 hover:bg-emerald-400 text-gray-50 flex items-center justify-center cursor-pointer shadow-[0_6px_24px_-4px_rgb(var(--acento)/0.6)] transition-transform duration-200 hover:scale-105 active:scale-95"
      >
        <Plus className="w-5 h-5" />
      </button>

      <div aria-live="polite" className="fixed bottom-20 right-5 z-40 pointer-events-none">
        {aviso && (
          <div className="page-fade glass-strong border border-gray-800 rounded-lg px-3 py-2 text-xs text-gray-100 flex items-center gap-2 shadow-xl">
            <Check className="w-3.5 h-3.5 text-sage-400" />
            {aviso}
          </div>
        )}
      </div>

      <Dialog.Root open={abierto} onOpenChange={setAbierto}>
        <Dialog.Portal>
          <Dialog.Overlay className="dialog-overlay fixed inset-0 z-50 bg-gray-950/80 backdrop-blur-sm" />
          <Dialog.Content
            aria-describedby={undefined}
            className="dialog-content fixed left-1/2 top-1/2 z-50 -translate-x-1/2 -translate-y-1/2 w-[calc(100%-2rem)] max-w-sm max-h-[85vh] overflow-y-auto p-5 bg-gray-900 border border-gray-800/80 rounded-2xl shadow-2xl focus:outline-none"
          >
            <div className="flex items-center justify-between mb-4">
              <Dialog.Title className="font-serif text-lg text-gray-50">Captura rápida</Dialog.Title>
              <Dialog.Close aria-label="Cerrar" className="text-gray-500 hover:text-gray-200 cursor-pointer">
                <X className="w-4 h-4" />
              </Dialog.Close>
            </div>

            <div className="flex gap-1.5 mb-4">
              {modos.map(m => (
                <button
                  key={m.valor}
                  type="button"
                  onClick={() => { setElegido(m.valor); setForm(f => ({ ...f, categoria_id: '' })); setError(null); }}
                  className={`flex-1 text-xs py-1.5 rounded-full border cursor-pointer font-medium transition-all ${modo === m.valor ? 'bg-emerald-500 border-emerald-500 text-gray-50' : 'border-gray-700 text-gray-400 hover:text-gray-200'}`}
                >
                  {m.label}
                </button>
              ))}
            </div>

            <form onSubmit={guardar} className="flex flex-col gap-3">
              {(modo === 'gasto' || modo === 'ingreso') && (
                <>
                  <Field label="Monto">
                    <input className={inputCls} type="number" inputMode="decimal" step="0.01" min="0" autoFocus
                      value={form.monto} onChange={e => setForm({ ...form, monto: e.target.value })} />
                  </Field>
                  <Field label="Categoría">
                    <select className={selectCls} value={form.categoria_id} onChange={e => setForm({ ...form, categoria_id: e.target.value })}>
                      <option value="">Sin categoría</option>
                      {catsDelTipo.map(c => <option key={c.id} value={c.id}>{c.emoji} {c.nombre}</option>)}
                    </select>
                  </Field>
                  <Field label="Descripción (opcional)">
                    <input className={inputCls} value={form.descripcion} onChange={e => setForm({ ...form, descripcion: e.target.value })} />
                  </Field>
                </>
              )}

              {modo === 'nota' && (
                <>
                  <Field label="Título">
                    <input className={inputCls} autoFocus value={form.titulo} onChange={e => setForm({ ...form, titulo: e.target.value })} />
                  </Field>
                  <Field label="Contenido">
                    <textarea className={textareaCls} value={form.contenido} onChange={e => setForm({ ...form, contenido: e.target.value })} />
                  </Field>
                </>
              )}

              {modo === 'meta' && (
                metas.length === 0 ? (
                  <p className="text-sm text-gray-500">No hay metas activas con valor objetivo.</p>
                ) : (
                  <>
                    <Field label="Meta">
                      <select className={selectCls} value={form.meta_id} onChange={e => setForm({ ...form, meta_id: e.target.value })}>
                        <option value="">Elige una meta</option>
                        {metas.map(m => <option key={m.id} value={m.id}>{m.titulo} ({m.valor_actual}/{m.valor_meta})</option>)}
                      </select>
                    </Field>
                    <Field label="Sumar avance">
                      <input className={inputCls} type="number" inputMode="decimal" step="any" min="0"
                        value={form.avance} onChange={e => setForm({ ...form, avance: e.target.value })} />
                    </Field>
                  </>
                )
              )}

              {error && <p className="text-xs text-rose-400">{error}</p>}
              <Btn variant="primary" type="submit" disabled={guardando || (modo === 'meta' && metas.length === 0)}>
                {guardando ? 'Guardando...' : 'Guardar'}
              </Btn>
            </form>
          </Dialog.Content>
        </Dialog.Portal>
      </Dialog.Root>
    </>
  );
}
