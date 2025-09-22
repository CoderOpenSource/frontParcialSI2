// src/pages/Dashboard.tsx
import { useState, useMemo, useEffect, Suspense, lazy } from "react";
import Header from "../components/dashboard/Header";
import Sidebar from "../components/dashboard/SideBar";
import Footer from "../components/dashboard/Footer";
import ChatWidget from "../views/ChatWidget.tsx";

import type { View } from "../types/views";
import { motion, AnimatePresence } from "framer-motion";
import {
    LayoutDashboard,
    Users,
    ShoppingCart,
    Map,
    Building2,
    BusFront,
    BadgeCheck,
    UserCog,
    Clock4,
    ListChecks,
    Loader2,
    CreditCard,
    Receipt,
    BarChart3,
    ClipboardCheck,
    LineChart,
    ShieldCheck,   // Roles
    Layers,
    DoorOpen,
    Image as ImageIcon,
    Link2,
    Megaphone,
} from "lucide-react";

// ================= Code-splitting por vista =================
const ResumenView     = lazy(() => import("../views/ResumenView"));
const PassengersView  = lazy(() => import("../views/passenger/PassengersView.tsx"));
const VentasView      = lazy(() => import("../views/ventas/OrdersView.tsx"));
const PaymentsView    = lazy(() => import("../views/ventas/PaymentsView.tsx"));
const RoutesView      = lazy(() => import("../views/catalog/RoutesView"));
const UsuariosView    = lazy(() => import("../views/accounts/UsuariosView.tsx"));
const BitacoraView    = lazy(() => import("../views/accounts/BitacoraView.tsx"));
// Catálogo
const OficinasView    = lazy(() => import("../views/catalog/OfficeView.tsx"));
const BusesView       = lazy(() => import("../views/catalog/BusesView.tsx"));
const CrewView        = lazy(() => import("../views/catalog/CrewView.tsx"));
const Licenses        = lazy(() => import("../views/catalog/LicensesView.tsx"));
const SalidasView     = lazy(() => import("../views/catalog/DeparturesView.tsx"));
const ReceiptsView    = lazy(() => import("../views/ventas/ReceiptsView.tsx"));
const ReportesView    = lazy(() => import("../views/reportes/ReportesFinanzasView.tsx"));
const BoardingView    = lazy(() => import("../views/boarding/BoardingView.tsx"));
const ForecastIAView  = lazy(() => import("../views/ia/ForecastIAView.tsx"));

// 👉 NUEVO: Roles
const RolesView       = lazy(() => import("../views/accounts/RolesView.tsx"));

// 👉 NUEVO: Estructura (simuladas)
const BloquesView     = lazy(() => import("../views/estructura/BloquesView.tsx"));
const PisosView       = lazy(() => import("../views/estructura/PisosView.tsx"));
const UnidadesView    = lazy(() => import("../views/estructura/UnidadesView.tsx"));
const UnidadFotosView = lazy(() => import("../views/estructura/UnidadGaleriaView.tsx"));
const UsuarioUnidadView = lazy(() => import("../views/estructura/UsuarioUnidadView.tsx"));

const AvisosView = lazy(() => import("../views/avisos/AvisosView.tsx"));

// 👉 NUEVAS vistas de Finanzas
const FinConfigView   = lazy(() => import("../views/finanzas/ConfigView.tsx"));
const FinCuotasView   = lazy(() => import("../views/finanzas/CuotasView.tsx"));
const FinPagosView    = lazy(() => import("../views/finanzas/PagosView.tsx"));
const FinReportesView = lazy(() => import("../views/finanzas/ConfigView.tsx"));
const FinMultasView   = lazy(() => import("../views/finanzas/MultasView.tsx"));
const ReportesKPIView    = lazy(() => import("../views/reportes/ReportesFinanzasKPIView.tsx"));

// ================= Íconos por vista =================
const ICONS: Record<View, React.FC<React.SVGProps<SVGSVGElement>>> = {
    resumen:   LayoutDashboard,
    pasajeros: Users,
    ventas:    ShoppingCart,
    pagos:     CreditCard,
    recibos:   Receipt,
    rutas:     Map,
    usuarios:  UserCog,
    bitacora:  Clock4,
    oficinas:  Building2,
    buses:     BusFront,
    crews:     ListChecks,
    salidas:   Clock4,
    licenses:  BadgeCheck,
    reportes:  BarChart3,
    embarque:  ClipboardCheck,
    "ia-forecast": LineChart,
    roles:     ShieldCheck,

    // 👉 NUEVOS (Estructura)
    bloques:   Building2,
    pisos:     Layers,
    unidades:  DoorOpen,
    "unidad-fotos": ImageIcon,
    "usuario-unidad": Link2,
    avisos: Megaphone,
    "fin-config":  ShieldCheck,   // o el que prefieras
    "fin-cuotas":  ClipboardCheck,
    "fin-pagos":   CreditCard,
    "fin-reportes": BarChart3,
    "fin-multas":  ListChecks,
    "reportes-kpis": BarChart3,
};

export default function Dashboard() {
    const [open, setOpen] = useState(false);
    const [activeView, setActiveView] = useState<View>("resumen");

    const { title, subtitle } = useMemo(() => {
        switch (activeView) {
            case "ventas":       return { title: "Ventas",    subtitle: "Registro y reporte de ventas" };
            case "pagos":        return { title: "Pagos",     subtitle: "Cobros, confirmaciones y recibos" };
            case "recibos":      return { title: "Recibos",   subtitle: "Comprobantes PDF y detalle de emisión" };
            case "pasajeros":    return { title: "Pasajeros", subtitle: "Gestión de pasajeros" };
            case "rutas":        return { title: "Rutas",     subtitle: "Gestión de rutas y buses" };
            case "roles":        return { title: "Roles y permisos", subtitle: "Gestión de roles (groups) y permisos" };
            case "usuarios":     return { title: "Usuarios",  subtitle: "Gestión de cuentas y roles" };
            case "bitacora":     return { title: "Bitácora",  subtitle: "Auditoría del sistema" };
            case "oficinas":     return { title: "Oficinas",  subtitle: "Sedes y puntos de venta" };
            case "buses":        return { title: "Buses",     subtitle: "Flota vehicular" };
            case "crews":        return { title: "Empleados", subtitle: "Choferes y ayudantes" };
            case "salidas":      return { title: "Salidas",   subtitle: "Departures programados" };
            case "licenses":     return { title: "Licencias", subtitle: "Gestión de licencias de choferes" };
            case "reportes":     return { title: "Reportes",  subtitle: "Descarga de PDF/Excel y análisis" };
            case "embarque":     return { title: "Embarque",  subtitle: "Control de abordaje y check-in de pasajeros" };
            case "ia-forecast":  return { title: "IA · Forecast", subtitle: "Predicción de ocupación por ruta y fecha" };

            // 👉 NUEVOS (Estructura)
            case "bloques":      return { title: "Bloques",   subtitle: "Torres / edificios del condominio" };
            case "pisos":        return { title: "Pisos",     subtitle: "Niveles dentro de cada bloque" };
            case "unidades":     return { title: "Unidades",  subtitle: "Departamentos / habitaciones por piso" };
            case "unidad-fotos": return { title: "Galería de Unidades", subtitle: "Fotos por unidad con orden y captions" };
            case "usuario-unidad": return { title: "Usuario–Unidad", subtitle: "Asignaciones, rol en unidad y principal" };

            case "avisos":
                return { title: "Avisos", subtitle: "Publicación y segmentación de avisos generales" };

            case "fin-config":
                return { title: "Finanzas · Configuración", subtitle: "Reglas y parámetros de expensas" };
            case "fin-cuotas":
                return { title: "Finanzas · Cuotas", subtitle: "Generación, items, estados y comprobantes" };
            case "fin-pagos":
                return { title: "Finanzas · Pagos", subtitle: "Registro, conciliación y anulaciones" };
            case "fin-reportes":
                return { title: "Finanzas · Reportes", subtitle: "Ingresos, egresos y morosidad" };
            case "fin-multas":
                return { title: "Finanzas · Multas", subtitle: "Catálogo y aplicación de multas" }; // 👈 NUEVO
            case "reportes-kpis":
                return { title: "Reportes · KPIs de finanzas", subtitle: "Recaudación, Cartera, Mora & Multas" };



            default:             return { title: "Resumen",   subtitle: "Estado general de operaciones" };
        }
    }, [activeView]);

    // Actualiza el título del documento (detalle pro)
    useEffect(() => {
        document.title = `${title} · Dashboard`;
    }, [title]);

    const Icon = ICONS[activeView] ?? LayoutDashboard;

    return (
        <div className="min-h-screen bg-white text-gray-900">
            <Header onToggleSidebar={() => setOpen(true)} />

            <div className="mx-auto grid max-w-7xl grid-cols-1 md:grid-cols-[18rem_1fr]">
                <Sidebar
                    open={open}
                    onClose={() => setOpen(false)}
                    onNavigate={(v) => setActiveView(v)}
                    active={activeView}
                />

                <main className="min-h-[70vh] border-l px-4 py-6 md:border-l-0 md:px-6">
                    {/* Encabezado de vista con icono */}
                    <div className="flex flex-wrap items-center justify-between gap-3">
                        <div className="flex items-center gap-3">
                            <div className="rounded-2xl border bg-white p-2 shadow-sm">
                                <Icon className="h-6 w-6" aria-hidden />
                            </div>
                            <div>
                                <h1 className="text-2xl font-semibold">{title}</h1>
                                <p className="text-sm text-gray-600">{subtitle}</p>
                            </div>
                        </div>
                    </div>

                    {/* Contenido con transiciones */}
                    <Suspense
                        fallback={
                            <div className="mt-6 inline-flex items-center gap-2 text-sm text-gray-500">
                                <Loader2 className="h-4 w-4 animate-spin" />
                                Cargando…
                            </div>
                        }
                    >
                        <AnimatePresence mode="wait">
                            <motion.div
                                key={activeView}
                                initial={{ opacity: 0, y: 6 }}
                                animate={{ opacity: 1, y: 0 }}
                                exit={{ opacity: 0, y: -6 }}
                                transition={{ duration: 0.18 }}
                                className="mt-4"
                            >
                                {activeView === "resumen"   && <ResumenView onNavigate={setActiveView} />}
                                {activeView === "pasajeros" && <PassengersView />}
                                {activeView === "ventas"    && <VentasView />}
                                {activeView === "pagos"     && <PaymentsView />}
                                {activeView === "rutas"     && <RoutesView />}

                                {/* 👉 Roles */}
                                {activeView === "roles"     && <RolesView />}

                                {activeView === "usuarios"  && <UsuariosView />}
                                {activeView === "bitacora"  && <BitacoraView />}

                                {activeView === "oficinas"  && <OficinasView />}
                                {activeView === "buses"     && <BusesView />}
                                {activeView === "crews"     && <CrewView />}
                                {activeView === "licenses"  && <Licenses />}

                                {activeView === "salidas"   && <SalidasView />}
                                {activeView === "recibos"   && <ReceiptsView />}
                                {activeView === "reportes"  && <ReportesView />}
                                {activeView === "embarque"  && <BoardingView />}
                                {activeView === "ia-forecast" && <ForecastIAView />}

                                {/* 👉 NUEVO: Estructura */}
                                {activeView === "bloques"      && <BloquesView />}
                                {activeView === "pisos"        && <PisosView />}
                                {activeView === "unidades"     && <UnidadesView />}
                                {activeView === "unidad-fotos" && <UnidadFotosView />}
                                {activeView === "usuario-unidad"  && <UsuarioUnidadView /> }

                                {activeView === "avisos" && <AvisosView />}

                                {activeView === "fin-config"   && <FinConfigView />}
                                {activeView === "fin-cuotas"   && <FinCuotasView />}
                                {activeView === "fin-pagos"    && <FinPagosView />}
                                {activeView === "fin-multas"   && <FinMultasView /> }
                                {activeView === "fin-reportes" && <FinReportesView />}
                                {activeView === "reportes-kpis" && <ReportesKPIView />}

                            </motion.div>
                        </AnimatePresence>
                    </Suspense>
                </main>
            </div>

            <Footer />
            <ChatWidget />
        </div>
    );
}
