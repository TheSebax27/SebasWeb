import { ArrowDownRight, ArrowUpRight, Minus } from 'lucide-react';
import { concluir, type Plazo } from '../lib/probabilidad';
import type { Serie } from '../lib/serie';

const num = (n: number, dec = 2) => n.toLocaleString('es-CO', { maximumFractionDigits: dec });

type Tono = 'bueno' | 'malo' | 'neutro';
export interface Mensaje { texto: string; tono: Tono }

const PUNTO: Record<Tono, string> = { bueno: 'bg-sage-400', malo: 'bg-rose-400', neutro: 'bg-gray-500' };

/** Frases sobre lo que está pasando ahora mismo. "bueno" favorece comprar; "malo", vender. */
export function mensajesEnVivo(precio: number, hoy: Serie | null, diario: number[], margen: { compra: number; venta: number }): Mensaje[] {
  const lista: Mensaje[] = [];

  if (hoy) {
    if (hoy.cierreAnterior) {
      const c = (precio / hoy.cierreAnterior - 1) * 100;
      lista.push(Math.abs(c) < 0.1
        ? { texto: 'Hoy está casi igual que ayer.', tono: 'neutro' }
        : { texto: `Hoy ${c > 0 ? 'sube' : 'baja'} ${num(Math.abs(c))}% frente a ayer.`, tono: c > 0 ? 'malo' : 'bueno' });
    }

    const valores = hoy.puntos.map(p => p[1]);
    const min = Math.min(...valores, precio), max = Math.max(...valores, precio);
    if (max > min) {
      const lugar = (precio - min) / (max - min);
      lista.push(lugar <= 0.2 ? { texto: `Está cerca de lo más barato del día (${num(min)}).`, tono: 'bueno' }
        : lugar >= 0.8 ? { texto: `Está cerca de lo más caro del día (${num(max)}).`, tono: 'malo' }
          : { texto: `Va a mitad del rango de hoy (${num(min)} a ${num(max)}).`, tono: 'neutro' });
    }

    const haceUnaHora = [...hoy.puntos].reverse().find(p => p[0] <= hoy.hora - 3_600_000);
    if (haceUnaHora) {
      const c = (precio / haceUnaHora[1] - 1) * 100;
      lista.push(Math.abs(c) < 0.1
        ? { texto: 'En la última hora casi no se ha movido.', tono: 'neutro' }
        : { texto: `En la última hora ${c > 0 ? 'subió' : 'bajó'} ${num(Math.abs(c))}%.`, tono: 'neutro' });
    }
  }

  const mes = diario.slice(-30);
  if (mes.length === 30) {
    const promedio = mes.reduce((s, v) => s + v, 0) / 30;
    const c = (precio / promedio - 1) * 100;
    lista.push(Math.abs(c) < 0.5
      ? { texto: `Está en línea con el promedio del último mes (${num(promedio)}).`, tono: 'neutro' }
      : { texto: `Está ${num(Math.abs(c))}% ${c > 0 ? 'más caro' : 'más barato'} que el promedio del último mes (${num(promedio)}).`, tono: c > 0 ? 'malo' : 'bueno' });
  }

  lista.push({ texto: `En ARQ comprarías cerca de ${num(precio * margen.compra)} y venderías cerca de ${num(precio * margen.venta)} (estimado).`, tono: 'neutro' });
  return lista;
}

/** `puntos` es el puntaje de las reglas con el precio en vivo; `semana`, lo que pasó antes en casos así. */
export function SenalViva({ par, puntos, semana, mensajes, hora, error }: {
  par: string;
  puntos: number;
  semana: Plazo | null;
  mensajes: Mensaje[];
  hora: Date | null;
  error: boolean;
}) {
  const lado = puntos > 0 ? 'comprar' : puntos < 0 ? 'vender' : null;
  const tonoHistoria = semana ? concluir(semana).tono : 'neutral';
  const respaldada = lado !== null && tonoHistoria === (lado === 'comprar' ? 'success' : 'error');
  const fuerte = Math.abs(puntos) >= 2;

  const accion = respaldada || fuerte ? lado : null;
  const titulo = accion === null ? 'Neutro: mejor esperar'
    : `${respaldada ? 'Buen' : 'Posible'} momento para ${accion}`;
  const apoyo = respaldada ? 'El historial de 10 años apoya esta señal, aunque no la garantiza.'
    : accion ? `Los indicadores dicen ${accion}, pero el historial no muestra que eso haya funcionado: ve con cuidado.`
      : lado ? `Hay una leve inclinación a ${lado}, insuficiente para actuar.`
        : 'Los indicadores no apuntan a ningún lado.';

  const estilo = accion === 'comprar' ? { caja: 'border-sage-400/60 from-sage-950', texto: 'text-sage-400', Ico: ArrowUpRight }
    : accion === 'vender' ? { caja: 'border-rose-500/60 from-rose-950', texto: 'text-rose-400', Ico: ArrowDownRight }
      : { caja: 'border-amber-500/50 from-amber-950/60', texto: 'text-amber-400', Ico: Minus };

  return (
    <div className={`rounded-2xl border-2 bg-gradient-to-br to-gray-900 p-5 flex flex-col gap-4 ${estilo.caja}`}>
      <div className="flex items-center justify-between gap-2 text-[11px] text-gray-400">
        <span className="font-semibold tracking-[0.16em] uppercase">Señal ahora · {par}</span>
        <span className="flex items-center gap-1.5">
          <span className={`w-1.5 h-1.5 rounded-full ${error || !hora ? 'bg-amber-400' : 'bg-sage-400 animate-pulse'}`} />
          {error ? 'Sin conexión, último dato' : hora ? `En vivo · ${hora.toLocaleTimeString('es-CO')}` : 'Con el último cierre'}
        </span>
      </div>

      <div className="flex items-center gap-3" aria-live="polite">
        <estilo.Ico className={`w-10 h-10 shrink-0 ${estilo.texto}`} />
        <div>
          <p className={`text-2xl font-bold leading-tight ${estilo.texto}`}>{titulo}</p>
          <p className="text-xs text-gray-300 mt-1">{apoyo}</p>
        </div>
      </div>

      <ul className="flex flex-col gap-2 border-t border-white/10 pt-3">
        {mensajes.map(m => (
          <li key={m.texto} className="flex items-start gap-2 text-sm text-gray-200">
            <span className={`w-2 h-2 rounded-full mt-1.5 shrink-0 ${PUNTO[m.tono]}`} />
            {m.texto}
          </li>
        ))}
      </ul>
    </div>
  );
}
