/* Revisa las alertas mientras la web esté abierta, en cualquier sección. */
import { useEffect } from 'react';
import { Bell, X } from 'lucide-react';
import { useAuth } from '../context/AuthContext';
import { guardarAlertas, leerAlertas, useAlertas, type Alerta } from '../lib/alertas';
import { precioMercado } from '../lib/serie';
import { leerMargen } from './Grafico';

const num = (n: number) => n.toLocaleString('es-CO', { maximumFractionDigits: 2 });
const texto = (a: Alerta) => `1 ${a.activo} ${a.tipo === 'comprar' ? 'bajó' : 'subió'} a ${num(a.precio)} ${a.moneda}. Alerta para ${a.tipo}.`;

export function VigiaAlertas() {
  const { perfil, tieneAcceso } = useAuth();
  const usuario = perfil && tieneAcceso('inversiones') ? perfil.id : '';
  const alertas = useAlertas(usuario);
  const hayPendientes = alertas.some(a => !a.disparada);

  useEffect(() => {
    if (!usuario || !hayPendientes) return;
    async function revisar() {
      const pendientes = leerAlertas(usuario).filter(a => !a.disparada);
      const cumplidas = new Set<string>();
      for (const par of new Set(pendientes.map(a => `${a.activo}/${a.moneda}`))) {
        const [activo, moneda] = par.split('/');
        const medio = await precioMercado(activo, moneda);
        if (medio === null) continue;
        const margen = leerMargen(par);
        for (const a of pendientes.filter(x => x.activo === activo && x.moneda === moneda)) {
          if (a.tipo === 'comprar' ? medio * margen.compra <= a.precio : medio * margen.venta >= a.precio) cumplidas.add(a.id);
        }
      }
      if (!cumplidas.size) return;
      // Se vuelve a leer: pudo cambiar mientras llegaban los precios.
      const nuevas: Alerta[] = [];
      const lista = leerAlertas(usuario).map(a => {
        if (!cumplidas.has(a.id) || a.disparada) return a;
        const cumplida = { ...a, disparada: Date.now() };
        nuevas.push(cumplida);
        return cumplida;
      });
      if (!guardarAlertas(usuario, lista)) return;
      for (const a of nuevas) {
        try {
          if ('Notification' in window && Notification.permission === 'granted') new Notification('SebasWeb', { body: texto(a), icon: '/logo-arana.webp' });
        } catch { /* en algunos celulares no se permite; queda el aviso en pantalla */ }
      }
    }
    revisar();
    const id = window.setInterval(revisar, 15_000);
    return () => window.clearInterval(id);
  }, [usuario, hayPendientes]);

  const avisos = alertas.filter(a => a.disparada && !a.vista);
  if (!avisos.length) return null;
  return (
    <div className="fixed left-4 right-4 sm:right-auto bottom-4 z-50 flex flex-col gap-2 sm:max-w-sm" role="alert">
      {avisos.map(a => (
        <div key={a.id} className="glass-strong rounded-xl px-4 py-3 flex items-center gap-3 shadow-2xl">
          <Bell className="w-4 h-4 text-emerald-400 shrink-0" />
          <p className="text-sm text-gray-100 flex-1">{texto(a)}</p>
          <button aria-label="Cerrar aviso" className="text-gray-500 hover:text-gray-100 cursor-pointer"
            onClick={() => guardarAlertas(usuario, leerAlertas(usuario).map(x => (x.id === a.id ? { ...x, vista: true } : x)))}>
            <X className="w-4 h-4" />
          </button>
        </div>
      ))}
    </div>
  );
}
