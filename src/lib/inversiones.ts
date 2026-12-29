import type { Operacion } from '../types';

export interface Posicion {
  activo: string;
  moneda: string;
  cantidad: number;
  costo: number;      // lo invertido en lo que aún tienes, comisiones incluidas
  realizado: number;  // ganancia/pérdida ya cerrada con ventas
  comisiones: number;
  /** true si hay ventas por más de lo que había (p. ej. se borró una compra). */
  inconsistente: boolean;
}

export const clavePar = (activo: string, moneda: string) => `${activo}/${moneda}`;

// Tolerancia para restos de redondeo al vender todo.
const CASI_CERO = 1e-8;

function enOrden(a: Operacion, b: Operacion) {
  if (a.fecha !== b.fecha) return a.fecha.localeCompare(b.fecha);
  // El mismo día, las compras van primero para que la venta tenga de dónde salir.
  if (a.tipo !== b.tipo) return a.tipo === 'compra' ? -1 : 1;
  return a.creado_en.localeCompare(b.creado_en);
}

/** Costo promedio ponderado por par. */
export function calcularPosiciones(ops: Operacion[]): Posicion[] {
  const mapa = new Map<string, Posicion>();

  for (const op of [...ops].sort(enOrden)) {
    const clave = clavePar(op.activo, op.moneda);
    const p = mapa.get(clave) ?? {
      activo: op.activo, moneda: op.moneda,
      cantidad: 0, costo: 0, realizado: 0, comisiones: 0, inconsistente: false,
    };
    const cantidad = Number(op.cantidad);
    const bruto = cantidad * Number(op.precio);
    const comision = Number(op.comision);
    p.comisiones += comision;

    if (op.tipo === 'compra') {
      p.cantidad += cantidad;
      p.costo += bruto + comision;
    } else {
      if (cantidad > p.cantidad + CASI_CERO) p.inconsistente = true;
      const vendida = Math.min(cantidad, p.cantidad);
      const costoVendido = p.cantidad > 0 ? (p.costo / p.cantidad) * vendida : 0;
      p.realizado += bruto - comision - costoVendido;
      p.cantidad -= vendida;
      p.costo -= costoVendido;
    }
    if (p.cantidad < CASI_CERO) { p.cantidad = 0; p.costo = 0; }
    mapa.set(clave, p);
  }

  return [...mapa.values()].sort((a, b) => b.costo - a.costo);
}

