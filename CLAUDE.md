# SebasWeb — CLAUDE.md

## Descripción general
App web personal de Sebastián. Dashboard con accesos directos a: galería de tableros/módulos (fotos en Drive), finanzas (transacciones + créditos + préstamos), metas, rutinas de gym, notas, entretenimiento (películas/series/juegos) y eventos (conciertos + partidos). Permisos granulares por sección y por módulo para usuarios no-admin.

## Stack
- **Frontend:** React 18 + TypeScript + Vite + React Router v6 (rutas con lazy loading)
- **Backend:** Supabase (Auth, Postgres con RLS, Edge Functions en Deno/TypeScript)
- **Almacenamiento fotos:** Google Drive via OAuth2 refresh token
- **CSS:** Tailwind CSS v4 via `@tailwindcss/vite` (sin `tailwind.config.ts`) — todo el theming vive en `@theme` dentro de `src/index.css`
- **Tipografía:** Inter para todo; `font-serif` quedó como alias de títulos en Inter 700
- **Iconos:** `lucide-react`
- **Componentes compartidos:** `src/components/UI.tsx` — `Icon`, `SparkleSeal`, `Wordmark`, `PageHeader`, `Btn`, `Field`, `inputCls`/`selectCls`/`textareaCls`, `Badge`, `StatTile`, `EmptyState`, `Card`, `LazyImage`, `ConfirmDialog`
- **Deploy:** Vercel (frontend) + Supabase (backend/functions)

## Sistema de diseño
El tema es **oscuro** (negro neutro + rojo vivo, títulos en Inter negrita, marca y mes en Fraunces; barra superior de borde a borde) y se define remapeando las escalas de color de Tailwind dentro de `@theme` (no hay clases `.page`/`.card`/`.btn` genéricas — los componentes usan utilidades de Tailwind directamente, apoyándose en los helpers de `UI.tsx`):

- **`gray-*`** → negro neutro / blanco (`gray-950` #0E0E12 fondo, `gray-50` #F7F7F8 texto). Es una escala remapeada, no el gris de Tailwind.
- **`emerald-*`** → carmesí/rojo envejecido (`emerald-500` #E11D42), es el acento principal pese al nombre de la clase (histórico del rediseño). Úsalo para focos, estados activos y CTAs primarios.
- **`sage-*`** (400/900/950) → verde apagado, reservado solo para estados de "éxito" (ej. balance positivo, completado).
- **Clases utilitarias propias:** `.glass` / `.glass-strong` (vidrio esmerilado), `.grain` (textura de ruido), `.drift-slow`/`.drift-slower` (blobs flotantes de fondo), `.page-fade` (fade-in de página), `.scrollbar-none`, `.progress-fill` (barra de Metas), animaciones de diálogo Radix (`.dialog-overlay`, `.dialog-content`).
- **Responsive:** Navbar con menú hamburguesa en `< md`, dropdown de usuario en vez de lista de acciones.

## Estructura de carpetas
```
src/
  App.tsx                    # Router principal — todas las rutas, lazy loading, ScrollToTop
  types.ts                   # Todas las interfaces TypeScript (incluye permisos granulares)
  supabaseClient.ts          # Cliente Supabase singleton
  context/AuthContext.tsx    # Sesión + perfil + tieneAcceso()/puedeEditar()/puedeVerModulo()
  components/
    Navbar.tsx               # Nav responsive: links desktop, hamburguesa + dropdown de usuario en mobile
    ProtectedRoute.tsx       # Guard de rutas por rol y/o por sección (permisos)
    UI.tsx                   # Librería de componentes compartidos (ver arriba)
    CapturaRapida.tsx        # Botón "+" global (atajo N): gasto/ingreso, nota o avance de meta según permisos
    Radar.tsx                # Panel en vivo de Inversiones: señales, rangos y aciertos pasados
    Grafico.tsx              # Gráfico 1D-5A y precios Comprar/Vender estimados (dentro del Radar)
    SenalViva.tsx            # Tarjeta en vivo: comprar, vender o neutro, con mensajes
    Alertas.tsx              # Alertas de precio (localStorage, por usuario)
    Boletas.tsx              # Álbum de boletas de conciertos y partidos (Eventos)
    GaleriaFotos.tsx         # Tarjeta de foto, visor con flechas y precarga de las galerías de tableros
    VigiaAlertas.tsx         # Las revisa en toda la app mientras esté abierta
    Cambio.tsx               # Tasas en vivo y convertidor de divisas (Inversiones)
  lib/temas.ts               # Temas de traje (colores en index.css); se eligen en el menú de usuario
  lib/cambios.ts             # avisarCambio()/useAlCambiar(): recarga la página abierta tras una captura
  lib/inversiones.ts         # Costo promedio y ganancia realizada/no realizada
  lib/mercado.ts             # Precio en vivo (Coinbase, cada 10s) e historial diario (exchange-api)
  lib/senales.ts             # Reexporta supabase/functions/_shared/senales.ts (fuente única de las señales)
  pages/
    Login.tsx                # Página de login
    Dashboard.tsx            # Home — resumen por sección con accesos directos (según permisos)
    Modulos.tsx              # Lista de tableros/módulos
    ModuloDetalle.tsx        # Detalle + galería + sub-módulos (crear/eliminar)
    SubmoduloDetalle.tsx     # Detalle de sub-módulo con galería propia (breadcrumb incluido)
    CrearModulo.tsx          # Formulario crear módulo (solo admin)
    Usuarios.tsx             # Gestión de usuarios + permisos granulares (solo admin)
    Finanzas.tsx             # Ingresos/gastos por categoría + créditos + préstamos
    Inversiones.tsx          # Compra/venta de divisas: posiciones, resultado, reglas propias y tasa de referencia
    Metas.tsx                # Objetivos con barra de progreso y fecha límite
    Gym.tsx                  # Rutinas → días → ejercicios (series/reps/peso en kg o lbs)
    Notas.tsx                # Notas de colores con modal de edición
    Entretenimiento.tsx      # Películas, series y juegos (quiero/en progreso/visto) + portada
    Eventos.tsx              # Conciertos y partidos (fui / quiero ir) + foto

supabase/functions/
  _shared/
    auth.ts                  # crearClienteAdmin(), requireAdmin()
    cors.ts                  # corsHeaders + handleCors()
    google-drive.ts          # obtenerAccessToken(), crearCarpetaModulo(), crearSubcarpeta(), subirArchivoADrive(), urlMiniaturaDrive()
  crear-modulo/              # POST: crea carpeta en Drive + registro en BD
  crear-submodulo/           # POST {nombre, descripcion, modulo_id}: crea subcarpeta en Drive + registro en BD
  crear-usuario/             # POST: crea usuario en Auth + perfil en BD
  subir-foto/                # POST multipart {modulo_id, foto, descripcion}: sube foto a Drive + BD
  subir-foto-submodulo/      # POST multipart {submodulo_id, foto, descripcion}: sube foto al sub-módulo
  subir-foto-evento/         # POST multipart {item_id, tabla: "conciertos"|"partidos", foto}
  subir-portada-entretenimiento/ # POST multipart {item_id, portada, tipo: "pelicula"|"serie"|"juego"}
  eliminar-foto/             # POST {foto_id, tipo: "modulo"|"submodulo"}: borra de Drive + BD
  eliminar-foto-evento/      # POST {item_id, tabla: "conciertos"|"partidos"}
  eliminar-portada-entretenimiento/ # POST {item_id}: borra portada de Drive (BD la borra el cliente)
  vigilar-precios/           # Cron cada minuto: avisos por Telegram (objetivo, límite, señales)

supabase/
  nuevas_secciones.sql       # Tablas base: transacciones, metas, rutinas, notas, entretenimiento
  gym_rediseno.sql           # Rediseño gym con nivel días: dias_rutina + ejercicios_rutina
  gym_unidad.sql             # Agrega unidad ('kg'/'lbs') a ejercicios_rutina
  finanzas_setup.sql         # Tabla categorias_finanzas + recrear transacciones con categoria_id
  submodulos_setup.sql       # Tablas submodulos y submodulo_fotos
  permisos_setup.sql         # Columna permisos (jsonb) en perfiles — permisos granulares
  notas_v2.sql               # Notas: categoria, etiqueta, favorita, fijada
  creditos_setup.sql         # Tabla creditos (créditos/deudas con cuotas)
  prestamos_setup.sql        # Tabla prestamos (prestado/recibido a personas)
  inversiones_setup.sql      # Tablas inversiones_operaciones e inversiones_activos
  alertas_setup.sql          # Tabla inversiones_alertas + tarea programada (pg_cron)
  conciertos_setup.sql       # Tabla conciertos
  partidos_setup.sql         # Tabla partidos
  entretenimiento_v2.sql     # Agrega portada/plataforma/fecha_finalizado a entretenimiento
```

## Rutas
| Ruta | Componente | Acceso |
|------|-----------|--------|
| `/login` | Login | Público |
| `/` | Dashboard | Autenticado |
| `/tableros` | Modulos | Sección `galeria` |
| `/tableros/nuevo` | CrearModulo | Admin |
| `/tableros/:id` | ModuloDetalle | Sección `galeria` |
| `/tableros/:id/submodulos/:subId` | SubmoduloDetalle | Sección `galeria` |
| `/finanzas` | Finanzas | Sección `finanzas` |
| `/inversiones` | Inversiones | Sección `inversiones` |
| `/metas` | Metas | Sección `metas` |
| `/gym` | Gym | Sección `gym` |
| `/notas` | Notas | Sección `notas` |
| `/entretenimiento` | Entretenimiento | Sección `entretenimiento` |
| `/eventos` | Eventos | Sección `eventos` |
| `/usuarios` | Usuarios | Admin |

Un usuario `admin` tiene acceso completo a todo sin pasar por el chequeo de permisos.

## Variables de entorno

### Frontend (.env)
```
VITE_SUPABASE_URL=
VITE_SUPABASE_ANON_KEY=
```

### Edge Functions (Supabase Secrets)
```
SUPABASE_URL=
SUPABASE_SERVICE_ROLE_KEY=
GOOGLE_CLIENT_ID=        # App OAuth2 tipo "Web" en Google Cloud Console
GOOGLE_CLIENT_SECRET=    # Secret de esa app
GOOGLE_REFRESH_TOKEN=    # Generado via OAuth Playground con cuenta silvasebastian2703@gmail.com
DRIVE_ROOT_FOLDER_ID=    # ID de carpeta raíz en Google Drive (Mi unidad, compartida con la app OAuth)

# Opcionales — subcarpetas específicas en Drive. Si falta alguna, cae en cascada
# (carpeta del tipo → DRIVE_ENTRETENIMIENTO_FOLDER_ID/DRIVE_EVENTOS_FOLDER_ID → DRIVE_ROOT_FOLDER_ID)
DRIVE_EVENTOS_FOLDER_ID=
DRIVE_ENTRETENIMIENTO_FOLDER_ID=
DRIVE_PELICULAS_FOLDER_ID=
DRIVE_SERIES_FOLDER_ID=
DRIVE_JUEGOS_FOLDER_ID=

# Avisos por Telegram (vigilar-precios)
TELEGRAM_BOT_TOKEN=
TELEGRAM_CHAT_ID=
ALERTAS_USUARIO_ID=      # UUID del usuario cuyas inversiones se vigilan
CRON_SECRET=             # Cadena aleatoria; la misma que se guarda en Vault
```

> El refresh token no expira salvo revocación manual en myaccount.google.com/permissions.
> Se migró de Service Account a OAuth2 porque las SA no tienen cuota de almacenamiento.

## Base de datos (Supabase / Postgres)

### Perfiles y permisos
| Tabla | Campos clave |
|-------|-------------|
| `perfiles` | `id` (=auth.uid), `email`, `nombre`, `rol` (admin/visualizador), `activo`, `permisos` (jsonb, ver `PermisosUsuario` en `types.ts`) |

`permisos` tiene forma `{ pestanas: Record<seccion, bool>, edicion: Record<seccion, bool>, modulos_todos: bool, modulos_ids: string[] }`, con secciones: `galeria`, `finanzas`, `metas`, `gym`, `notas`, `entretenimiento`, `eventos`, `inversiones`. Resuelto/mergeado con defaults en `AuthContext.resolverPermisos()`.

### Tableros/Módulos
| Tabla | Campos clave |
|-------|-------------|
| `modulos` | `id`, `nombre`, `descripcion`, `drive_folder_id`, `creado_por`, timestamps |
| `modulo_fotos` | `id`, `modulo_id`, `drive_file_id`, `url_publica`, `descripcion`, `orden`, `creado_en` |
| `submodulos` | `id`, `modulo_id` → modulos, `nombre`, `descripcion`, `drive_folder_id`, `creado_por`, `creado_en` |
| `submodulo_fotos` | `id`, `submodulo_id` → submodulos, `drive_file_id`, `url_publica`, `descripcion`, `orden`, `creado_en` |

### Finanzas
| Tabla | Campos clave |
|-------|-------------|
| `categorias_finanzas` | `id`, `nombre`, `tipo` (ingreso/gasto/ambos), `emoji` |
| `transacciones` | `id`, `tipo` (ingreso/gasto), `categoria_id` → categorias_finanzas, `monto`, `descripcion`, `fecha` |
| `creditos` | `id`, `nombre`, `entidad`, `tipo` (credito/tarjeta/hipoteca/vehiculo/otro), `monto_total`, `cuotas_total`, `cuotas_pagadas`, `monto_cuota`, `tasa_interes`, `fecha_inicio`, `fecha_proximo_pago`, `descripcion`, `estado` (activo/pagado) |
| `prestamos` | `id`, `tipo` (prestado/recibido), `persona`, `monto`, `descripcion`, `fecha`, `estado` (pendiente/parcial/saldado), `monto_devuelto`, `fecha_devolucion` |

### Metas
| Tabla | Campos clave |
|-------|-------------|
| `metas` | `id`, `titulo`, `descripcion`, `valor_meta`, `valor_actual`, `fecha_limite`, `completada` |

### Gym (3 niveles)
| Tabla | Campos clave |
|-------|-------------|
| `rutinas` | `id`, `nombre`, `descripcion` |
| `dias_rutina` | `id`, `rutina_id` → rutinas, `nombre`, `orden` |
| `ejercicios_rutina` | `id`, `dia_id` → dias_rutina, `nombre`, `series`, `reps` (texto, admite "8-12"), `peso_kg`, `unidad` (kg/lbs), `notas`, `orden` |

### Notas
| Tabla | Campos clave |
|-------|-------------|
| `notas` | `id`, `titulo`, `contenido`, `color` (hex), `creado_en`, `actualizado_en` |

### Entretenimiento
| Tabla | Campos clave |
|-------|-------------|
| `entretenimiento` | `id`, `titulo`, `tipo` (pelicula/serie/juego), `estado` (visto/quiero/en_progreso), `rating` (1-5), `notas`, `url_portada`, `drive_file_id`, `plataforma`, `fecha_finalizado` |

### Eventos
| Tabla | Campos clave |
|-------|-------------|
| `conciertos` | `id`, `artista`, `tour_festival`, `lugar`, `ciudad`, `fecha`, `estado` (fui/quiero_ir), `notas`, `url_portada`, `drive_file_id` |
| `partidos` | `id`, `descripcion`, `equipo_local`, `equipo_visitante`, `competicion`, `estadio`, `ciudad`, `fecha`, `resultado`, `estado` (fui/quiero_ir), `notas`, `url_portada`, `drive_file_id` |

Todas las tablas nuevas tienen RLS habilitado con política `authenticated` puede todo (el control de acceso fino se hace en frontend vía `permisos`, no vía RLS por fila).

## Roles y permisos
- **admin:** acceso completo a todas las secciones y módulos, bypassa `permisos`
- **visualizador:** acceso controlado por `perfil.permisos` — por sección (`pestanas`/`edicion`) y, en Módulos, por módulo específico (`modulos_todos` / `modulos_ids`)
- Lógica centralizada en `AuthContext`: `tieneAcceso(seccion)`, `puedeEditar(seccion)`, `puedeVerModulo(moduloId)`
- `ProtectedRoute` aplica el guard por `rolesPermitidos` (admin) y/o `seccion` (permiso granular)

## Google Drive — integración

### Flujo OAuth2 con refresh token
1. `google-drive.ts` llama a `https://oauth2.googleapis.com/token` con `grant_type=refresh_token`
2. El access_token se cachea en memoria del proceso (~1 hora)
3. Todas las llamadas llevan `supportsAllDrives=true`
4. Las fotos se hacen públicas con `role: reader, type: anyone`
5. URL de miniatura: `https://drive.google.com/thumbnail?id={fileId}&sz=w800`

### Flujos de subida/borrado de foto
- **Módulo/sub-módulo:** `subir-foto` / `subir-foto-submodulo` (multipart) → `eliminar-foto` (borra de Drive + BD)
- **Eventos (conciertos/partidos):** `subir-foto-evento` / `eliminar-foto-evento`
- **Portada de entretenimiento:** `subir-portada-entretenimiento` (carpeta según tipo pelicula/serie/juego) / `eliminar-portada-entretenimiento` (solo borra de Drive; el registro en BD lo borra el cliente directamente)

## Funcionalidades por sección

### Dashboard
- Tarjetas por sección (`SectionCard`) con resumen de stats, visibles solo si el usuario tiene acceso a esa sección
- Grid de stats por tarjeta se adapta según cantidad de filas (1/2/3+ columnas)
- `ScrollToTop` en `App.tsx` resetea el scroll en cada cambio de ruta

### Finanzas
- Categorías personalizadas (emoji + nombre + tipo ingreso/gasto/ambos)
- Resumen mensual: ingresos, gastos, balance
- Navegación mes a mes (‹ ›)
- Lista de transacciones agrupada por fecha
- Al agregar transacción: las categorías se filtran según si es ingreso o gasto
- Créditos/deudas con cuotas (tarjeta, hipoteca, vehículo, etc.) y préstamos a/de personas, con estado de pago

### Metas
- Metas con o sin valor numérico objetivo
- Barra de progreso con % y campo para sumar avance incremental
- Fecha límite con contador de días restantes (rojo si venció)
- Filtros: Activas / Completadas / Todas
- Resumen con conteos

### Gym
- Rutinas como acordeón (clic expande/cierra)
- Días como tabs dentro de cada rutina
- Ejercicios numerados con series × reps + peso (kg o lbs) + notas
- Reps acepta rangos de texto ("8-12", "al fallo", etc.)
- Edición inline de ejercicios

### Notas
- Grid de tarjetas de colores (8 colores disponibles)
- Modal de edición con paleta de colores circular
- Guardar también al hacer clic fuera del modal
- Ordenadas por `actualizado_en` desc

### Entretenimiento
- Filtro por tipo: Películas / Series / Juegos
- Filtro por estado: Lo quiero / En progreso / Visto-Jugado
- Rating con estrellas clicables (actualización inmediata)
- Cambio de estado directo desde la card
- Portada opcional (foto en Drive), plataforma y fecha de finalizado

### Eventos
- Conciertos y partidos en una misma sección, con estado "Fui" / "Quiero ir"
- Foto opcional por evento (Drive)
- Partidos incluyen equipos, competición, estadio y resultado

### Usuarios
- Gestión de cuentas (solo admin): alta vía Edge Function `crear-usuario`
- Edición de permisos granulares por sección (ver/editar) y por módulo

## Navegación / Navbar
- Desktop (`md+`): links horizontales con estado activo resaltado + dropdown de usuario (nombre, badge Admin, cerrar sesión) con cierre al hacer clic fuera
- Mobile (`< md`): botón hamburguesa que despliega los links en columna; el menú se cierra automáticamente al navegar

## Comandos
```bash
npm run dev      # Servidor de desarrollo Vite
npm run build    # Build de producción (tsc + vite build)

# Deploy de Edge Functions (reemplazar PROJECT_REF)
npx supabase functions deploy subir-foto                          --project-ref PROJECT_REF
npx supabase functions deploy subir-foto-submodulo                --project-ref PROJECT_REF
npx supabase functions deploy subir-foto-evento                   --project-ref PROJECT_REF
npx supabase functions deploy subir-portada-entretenimiento       --project-ref PROJECT_REF
npx supabase functions deploy eliminar-foto                       --project-ref PROJECT_REF
npx supabase functions deploy eliminar-foto-evento                --project-ref PROJECT_REF
npx supabase functions deploy eliminar-portada-entretenimiento    --project-ref PROJECT_REF
npx supabase functions deploy crear-modulo                        --project-ref PROJECT_REF
npx supabase functions deploy crear-submodulo                     --project-ref PROJECT_REF
npx supabase functions deploy crear-usuario                       --project-ref PROJECT_REF
npx supabase functions deploy vigilar-precios --no-verify-jwt     --project-ref PROJECT_REF
```

## SQL pendiente de ejecutar en Supabase
Si es una instalación nueva, ejecutar en orden en el SQL Editor:
1. `supabase/nuevas_secciones.sql` — tablas base de todas las secciones
2. `supabase/gym_rediseno.sql` — rediseño gym con nivel días
3. `supabase/gym_unidad.sql` — unidad kg/lbs en ejercicios
4. `supabase/finanzas_setup.sql` — categorías + recrear transacciones
5. `supabase/submodulos_setup.sql` — tablas `submodulos` y `submodulo_fotos`
6. `supabase/permisos_setup.sql` — columna `permisos` (jsonb) en `perfiles`
7. `supabase/creditos_setup.sql` — tabla `creditos`
8. `supabase/prestamos_setup.sql` — tabla `prestamos`
9. `supabase/conciertos_setup.sql` — tabla `conciertos`
10. `supabase/partidos_setup.sql` — tabla `partidos`
11. `supabase/entretenimiento_v2.sql` — columnas extra en `entretenimiento`
12. `supabase/inversiones_setup.sql` — tablas de inversiones (RLS: cada usuario ve solo lo suyo)
13. `supabase/alertas_setup.sql` — avisos por Telegram (requiere desplegar `vigilar-precios` antes)
14. `supabase/notas_v2.sql` — categorías, favoritas y fijadas en notas

### Inversiones
- Operaciones de compra/venta (`inversiones_operaciones`) y precios/reglas por par (`inversiones_activos`); RLS por `usuario_id`, a diferencia del resto de tablas
- Costo promedio ponderado; los totales nunca mezclan monedas
- Precio en vivo de Coinbase cada 10 s (solo con la página abierta); la venta se estima restando la mitad del margen de ARQ que el usuario anota
- Gráfico e historial del Radar: `api/serie.js` (función de Vercel, Yahoo Finance no oficial); si falla, usa Coinbase + exchange-api. No funciona con `npm run dev`
- Análisis del Radar: `lib/oficial.ts` (TRM de datos.gov.co y BCE, 10 años) y `lib/probabilidad.ts` (qué pasó en días parecidos; solo recomienda si hay ventaja estadística)
- No ejecuta operaciones. Las señales son reglas automáticas y se muestran junto a su tasa de acierto pasada
