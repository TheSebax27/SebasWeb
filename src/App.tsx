import { lazy, Suspense, useEffect } from 'react';
import { BrowserRouter, Routes, Route, useLocation } from 'react-router-dom';
import { AuthProvider } from './context/AuthContext';
import { ProtectedRoute } from './components/ProtectedRoute';
import Navbar from './components/Navbar';
import { CapturaRapida } from './components/CapturaRapida';
import { VigiaAlertas } from './components/VigiaAlertas';

function ScrollToTop() {
  const { pathname } = useLocation();
  useEffect(() => { window.scrollTo({ top: 0, behavior: 'instant' }); }, [pathname]);
  return null;
}

/* Carga diferida — cada página se descarga solo cuando se visita */
const Login           = lazy(() => import('./pages/Login').then(m => ({ default: m.Login })));
const Modulos         = lazy(() => import('./pages/Modulos').then(m => ({ default: m.Modulos })));
const ModuloDetalle   = lazy(() => import('./pages/ModuloDetalle').then(m => ({ default: m.ModuloDetalle })));
const CrearModulo     = lazy(() => import('./pages/CrearModulo').then(m => ({ default: m.CrearModulo })));
const Usuarios        = lazy(() => import('./pages/Usuarios').then(m => ({ default: m.Usuarios })));
const Finanzas        = lazy(() => import('./pages/Finanzas').then(m => ({ default: m.Finanzas })));
const Metas           = lazy(() => import('./pages/Metas').then(m => ({ default: m.Metas })));
const Gym             = lazy(() => import('./pages/Gym').then(m => ({ default: m.Gym })));
const Notas           = lazy(() => import('./pages/Notas').then(m => ({ default: m.Notas })));
const Entretenimiento = lazy(() => import('./pages/Entretenimiento').then(m => ({ default: m.Entretenimiento })));
const Eventos         = lazy(() => import('./pages/Eventos').then(m => ({ default: m.Eventos })));
const Inversiones     = lazy(() => import('./pages/Inversiones').then(m => ({ default: m.Inversiones })));
const Dashboard       = lazy(() => import('./pages/Dashboard').then(m => ({ default: m.Dashboard })));
const SubmoduloDetalle= lazy(() => import('./pages/SubmoduloDetalle').then(m => ({ default: m.SubmoduloDetalle })));

/* Con la app ya abierta y quieta, se bajan las secciones más usadas para que abran al instante. */
function adelantarPaginas() {
  const conexion = (navigator as Navigator & { connection?: { saveData?: boolean } }).connection;
  if (conexion?.saveData) return;
  [() => import('./pages/Finanzas'), () => import('./pages/Entretenimiento'), () => import('./pages/Eventos'),
    () => import('./pages/Inversiones'), () => import('./pages/Modulos'), () => import('./pages/Metas'),
    () => import('./pages/Gym'), () => import('./pages/Notas')].forEach(cargar => cargar().catch(() => {}));
}

function PageFallback() {
  return (
    <div className="flex items-center justify-center h-32">
      <div className="w-5 h-5 border-2 border-gray-700 border-t-emerald-500 rounded-full animate-spin" />
    </div>
  );
}

function Layout({ children }: { children: React.ReactNode }) {
  useEffect(() => {
    const id = window.setTimeout(adelantarPaginas, 2500);
    return () => window.clearTimeout(id);
  }, []);

  return (
    <>
      <div className="grain" />
      <div className="cuadricula" />
      <div className="fixed inset-0 z-0 overflow-hidden pointer-events-none">
        <div className="drift-slow absolute -top-32 left-1/4 w-[36rem] h-[36rem] bg-emerald-500/[0.09] rounded-full blur-3xl" />
        <div className="drift-slower absolute top-1/2 -right-20 w-[28rem] h-[28rem] bg-emerald-500/[0.07] rounded-full blur-3xl" />
      </div>
      <Navbar />
      <main className="relative z-10 pb-20">
        <Suspense fallback={<PageFallback />}>{children}</Suspense>
      </main>
      <CapturaRapida />
      <VigiaAlertas />
    </>
  );
}

function AdminRoute({ children }: { children: React.ReactNode }) {
  return (
    <ProtectedRoute rolesPermitidos={['admin']}>
      <Layout>{children}</Layout>
    </ProtectedRoute>
  );
}

function AuthRoute({ children }: { children: React.ReactNode }) {
  return (
    <ProtectedRoute>
      <Layout>{children}</Layout>
    </ProtectedRoute>
  );
}

function SeccionRoute({ children, seccion }: { children: React.ReactNode; seccion: 'galeria'|'finanzas'|'metas'|'gym'|'notas'|'entretenimiento'|'eventos'|'inversiones' }) {
  return (
    <ProtectedRoute seccion={seccion}>
      <Layout>{children}</Layout>
    </ProtectedRoute>
  );
}

export default function App() {
  return (
    <AuthProvider>
      <BrowserRouter>
        <ScrollToTop />
        <Suspense fallback={null}>
          <Routes>
            <Route path="/login" element={<Login />} />

            {/* Dashboard — home */}
            <Route path="/" element={<AuthRoute><Dashboard /></AuthRoute>} />

            {/* Galería/Módulos */}
            <Route path="/tableros" element={<SeccionRoute seccion="galeria"><Modulos /></SeccionRoute>} />
            <Route path="/tableros/nuevo" element={<AdminRoute><CrearModulo /></AdminRoute>} />
            <Route path="/tableros/:id" element={<SeccionRoute seccion="galeria"><ModuloDetalle /></SeccionRoute>} />
            <Route path="/tableros/:id/submodulos/:subId" element={<SeccionRoute seccion="galeria"><SubmoduloDetalle /></SeccionRoute>} />

            {/* Secciones */}
            <Route path="/finanzas"        element={<SeccionRoute seccion="finanzas"><Finanzas /></SeccionRoute>} />
            <Route path="/metas"           element={<SeccionRoute seccion="metas"><Metas /></SeccionRoute>} />
            <Route path="/gym"             element={<SeccionRoute seccion="gym"><Gym /></SeccionRoute>} />
            <Route path="/notas"           element={<SeccionRoute seccion="notas"><Notas /></SeccionRoute>} />
            <Route path="/entretenimiento" element={<SeccionRoute seccion="entretenimiento"><Entretenimiento /></SeccionRoute>} />
            <Route path="/eventos"         element={<SeccionRoute seccion="eventos"><Eventos /></SeccionRoute>} />
            <Route path="/inversiones"     element={<SeccionRoute seccion="inversiones"><Inversiones /></SeccionRoute>} />

            {/* Solo admin */}
            <Route path="/usuarios" element={<AdminRoute><Usuarios /></AdminRoute>} />
          </Routes>
        </Suspense>
      </BrowserRouter>
    </AuthProvider>
  );
}
