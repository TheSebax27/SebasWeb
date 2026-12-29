export type Rol = 'admin' | 'visualizador';

export type SeccionPermiso = 'galeria' | 'finanzas' | 'metas' | 'gym' | 'notas' | 'entretenimiento' | 'eventos' | 'inversiones';

export interface PermisosUsuario {
  pestanas: Record<SeccionPermiso, boolean>;
  edicion:  Record<SeccionPermiso, boolean>;
  modulos_todos: boolean;
  modulos_ids: string[];
}

export const PERMISOS_DEFAULT: PermisosUsuario = {
  pestanas: { galeria: true,  finanzas: false, metas: false, gym: false, notas: false, entretenimiento: false, eventos: false, inversiones: false },
  edicion:  { galeria: false, finanzas: false, metas: false, gym: false, notas: false, entretenimiento: false, eventos: false, inversiones: false },
  modulos_todos: true,
  modulos_ids: [],
};

export interface Perfil {
  id: string;
  email: string;
  nombre: string | null;
  rol: Rol;
  activo: boolean;
  creado_en: string;
  permisos: PermisosUsuario | null;
}

// Créditos / deudas con cuotas
export type TipoCredito = 'credito' | 'tarjeta' | 'hipoteca' | 'vehiculo' | 'otro';
export type EstadoCredito = 'activo' | 'pagado';

export interface Credito {
  id: string;
  nombre: string;
  entidad: string | null;
  tipo: TipoCredito;
  monto_total: number;
  cuotas_total: number;
  cuotas_pagadas: number;
  monto_cuota: number;
  tasa_interes: number | null;
  fecha_inicio: string;
  fecha_proximo_pago: string | null;
  descripcion: string | null;
  estado: EstadoCredito;
  creado_en: string;
}

export interface Modulo {
  id: string;
  nombre: string;
  descripcion: string | null;
  drive_folder_id: string;
  creado_por: string;
  creado_en: string;
  actualizado_en: string;
}

export interface ModuloFoto {
  id: string;
  modulo_id: string;
  drive_file_id: string;
  url_publica: string | null;
  descripcion: string | null;
  orden: number;
  creado_en: string;
}

// Finanzas
export type TipoTransaccion = 'ingreso' | 'gasto';

export interface CategoriaFinanzas {
  id: string;
  nombre: string;
  tipo: 'ingreso' | 'gasto' | 'ambos';
  emoji: string | null;
  creado_en: string;
}

export interface Transaccion {
  id: string;
  tipo: TipoTransaccion;
  categoria_id: string | null;
  monto: number;
  descripcion: string | null;
  fecha: string;
  creado_en: string;
  categorias_finanzas?: CategoriaFinanzas | null;
}

// Metas
export interface Meta {
  id: string;
  titulo: string;
  descripcion: string | null;
  valor_meta: number | null;
  valor_actual: number;
  fecha_limite: string | null;
  completada: boolean;
  creado_en: string;
}

// Gym
export interface Rutina {
  id: string;
  nombre: string;
  descripcion: string | null;
  creado_en: string;
}

export interface DiaRutina {
  id: string;
  rutina_id: string;
  nombre: string;
  orden: number;
}

export interface EjercicioRutina {
  id: string;
  dia_id: string;
  nombre: string;
  series: number;
  reps: string;
  peso_kg: number | null;
  unidad: 'kg' | 'lbs';
  notas: string | null;
  orden: number;
}

// Notas
export type CategoriaNota = 'personal' | 'trabajo' | 'ideas';

export interface Nota {
  id: string;
  titulo: string;
  contenido: string | null;
  color: string;
  creado_en: string;
  actualizado_en: string;
  // Columnas de notas_v2.sql
  categoria?: CategoriaNota | null;
  etiqueta?: string | null;
  favorita?: boolean;
  fijada?: boolean;
}

// Préstamos
export type TipoPrestamo = 'prestado' | 'recibido';
export type EstadoPrestamo = 'pendiente' | 'parcial' | 'saldado';

export interface Prestamo {
  id: string;
  tipo: TipoPrestamo;
  persona: string;
  monto: number;
  descripcion: string | null;
  fecha: string;
  estado: EstadoPrestamo;
  monto_devuelto: number;
  fecha_devolucion: string | null;
  creado_en: string;
}

// Sub-módulos
export interface Submodulo {
  id: string;
  modulo_id: string;
  nombre: string;
  descripcion: string | null;
  drive_folder_id: string;
  creado_por: string;
  creado_en: string;
}

export interface SubmoduloFoto {
  id: string;
  submodulo_id: string;
  drive_file_id: string;
  url_publica: string | null;
  descripcion: string | null;
  orden: number;
  creado_en: string;
}

// Entretenimiento
export type TipoEntretenimiento = 'pelicula' | 'serie' | 'juego';
export type EstadoEntretenimiento = 'visto' | 'quiero' | 'en_progreso';

export interface EntretenimientoItem {
  id: string;
  titulo: string;
  tipo: TipoEntretenimiento;
  estado: EstadoEntretenimiento;
  rating: number | null;
  notas: string | null;
  url_portada: string | null;
  drive_file_id: string | null;
  plataforma: string | null;
  fecha_finalizado: string | null;
  creado_en: string;
}

export type EstadoAsistencia = 'fui' | 'quiero_ir';

export interface Concierto {
  id: string;
  artista: string;
  tour_festival: string | null;
  lugar: string | null;
  ciudad: string | null;
  fecha: string | null;
  estado: EstadoAsistencia;
  notas: string | null;
  url_portada: string | null;
  drive_file_id: string | null;
  creado_en: string;
}

export interface Partido {
  id: string;
  descripcion: string;
  equipo_local: string | null;
  equipo_visitante: string | null;
  competicion: string | null;
  estadio: string | null;
  ciudad: string | null;
  fecha: string | null;
  resultado: string | null;
  estado: EstadoAsistencia;
  notas: string | null;
  url_portada: string | null;
  drive_file_id: string | null;
  creado_en: string;
}

// Inversiones (compra/venta de divisas)
export type TipoOperacion = 'compra' | 'venta';

export interface Operacion {
  id: string;
  tipo: TipoOperacion;
  activo: string;
  moneda: string;
  cantidad: number;
  precio: number;
  comision: number;
  plataforma: string | null;
  motivo: string | null;
  fecha: string;
  creado_en: string;
}

export interface ActivoInversion {
  id: string;
  activo: string;
  moneda: string;
  precio_venta: number | null;
  precio_compra: number | null;
  objetivo: number | null;
  limite: number | null;
  actualizado_en: string;
}
