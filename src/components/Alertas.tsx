import { useState, type FormEvent } from 'react';
import { Bell, Trash2 } from 'lucide-react';
import { useAuth } from '../context/AuthContext';
import { guardarAlertas, useAlertas, type Alerta } from '../lib/alertas';
import { inputCls, selectCls } from './UI';

const num = (n: number) => n.toLocaleString('es-CO', { maximumFractionDigits: 2 });

export function Alertas({ activos, monedas }: { activos: string[]; monedas: string[] }) {
  const { perfil } = useAuth();
  const usuario = perfil?.id ?? '';
  const alertas = useAlertas(usuario);
  const [activo, setActivo] = useState('USD');
  const [moneda, setMoneda] = useState('COP');
  const [tipo, setTipo] = useState<Alerta['tipo']>('comprar');
  const [precio, setPrecio] = useState('');
  const [error, setError] = useState<string | null>(null);

  function crear(e: FormEvent) {
    e.preventDefault();
    const valor = Number(precio);
    if (!(valor > 0)) { setError('Escribe el precio de la alerta'); return; }
    if (activo === moneda) { setError('Elige dos monedas distintas'); return; }
    const ok = guardarAlertas(usuario, [...alertas, { id: crypto.randomUUID(), activo, moneda, tipo, precio: valor }]);
    if (!ok) { setError('El navegador no dejó guardar la alerta'); return; }
    setPrecio(''); setError(null);
    // El navegador pregunta si permite notificaciones; si no, queda el aviso en pantalla.
    if ('Notification' in window && Notification.permission === 'default') Notification.requestPermission();
  }

  return (
    <section className="bg-gray-900/70 backdrop-blur-sm border border-gray-800 rounded-xl p-5 mb-8 flex flex-col gap-4">
      <h2 className="text-sm font-semibold text-gray-100 flex items-center gap-2"><Bell className="w-4 h-4 text-emerald-400" /> Alertas de precio</h2>

      <form onSubmit={crear} className="grid grid-cols-2 sm:grid-cols-5 gap-2">
        <select className={selectCls} aria-label="Quiero" value={tipo} onChange={e => setTipo(e.target.value as Alerta['tipo'])}>
          <option value="comprar">Comprar si baja a</option>
          <option value="vender">Vender si sube a</option>
        </select>
        <select className={selectCls} aria-label="Divisa" value={activo} onChange={e => setActivo(e.target.value)}>
          {activos.map(a => <option key={a}>{a}</option>)}
        </select>
        <select className={selectCls} aria-label="Moneda" value={moneda} onChange={e => setMoneda(e.target.value)}>
          {monedas.map(m => <option key={m}>{m}</option>)}
        </select>
        <input className={inputCls} type="number" step="any" min="0" placeholder="Precio" aria-label="Precio" value={precio} onChange={e => setPrecio(e.target.value)} />
        <button type="submit" className="rounded-lg bg-emerald-500 text-gray-50 text-xs font-semibold px-3 py-2 hover:brightness-110 cursor-pointer">Crear alerta</button>
      </form>
      {error && <p className="text-xs text-rose-400">{error}</p>}

      {alertas.map(a => (
        <div key={a.id} className="flex items-center gap-3 border-t border-gray-800/60 pt-3">
          <div className="flex-1">
            <div className="text-sm text-gray-100 tabular-nums">1 {a.activo} = {num(a.precio)} {a.moneda}</div>
            <div className="text-xs text-gray-500">
              {a.tipo === 'comprar' ? 'Comprar' : 'Vender'}
              {a.disparada ? ` · se cumplió ${new Date(a.disparada).toLocaleString('es-CO', { day: 'numeric', month: 'short', hour: '2-digit', minute: '2-digit' })}` : ' · esperando'}
            </div>
          </div>
          <button aria-label="Eliminar alerta" className="text-gray-500 hover:text-rose-400 cursor-pointer"
            onClick={() => guardarAlertas(usuario, alertas.filter(x => x.id !== a.id))}>
            <Trash2 className="w-4 h-4" />
          </button>
        </div>
      ))}

      <p className="text-[11px] text-gray-600">
        Se revisan cada 15 segundos mientras la web esté abierta en este dispositivo. El precio de ARQ es estimado: confírmalo en la app.
      </p>
    </section>
  );
}
