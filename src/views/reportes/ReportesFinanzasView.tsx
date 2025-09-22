// src/views/reportes/ReportesFinanzasView.tsx
import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { toast } from "sonner";
import {
    FileText, Download, Filter, Calendar, Building2, Home, Layers,
    Receipt, Banknote, UsersRound, Trophy, ListChecks, CreditCard
} from "lucide-react";

import {
    getOverview,
    getRecaudacion,
    getCartera,
    getMoraYMultas,
    getTopDeudores,
    getCuotas,
    getPagos,
    downloadCuotasPdf,
    downloadCuotasXlsx,
    downloadCuotasDocx,
    downloadPagosPdf,
    downloadPagosXlsx,
    downloadPagosDocx,
    downloadTopDeudoresPdf,
    downloadTopDeudoresXlsx,
    downloadTopDeudoresDocx,
    type FinanzasFilters,
} from "../../services/reportsFinanzas";

// 🚀 selects desde estructura
import {
    listBloquesLite,
    listPisos,
    listPisosByBloqueLite,
    listUnidadesLite,
    type Piso,
} from "../../services/estructura";

type Row = Record<string, any>;
type Apartado = "deudores" | "cuotas" | "pagos";
type Opt = { value: string; label: string };

/* ================= UI Bits ================= */
const Spinner = () => (
    <svg className="h-4 w-4 animate-spin" viewBox="0 0 24 24" aria-hidden="true">
        <circle className="opacity-25" cx="12" cy="12" r="10" stroke="currentColor" strokeWidth="4" />
        <path className="opacity-75" fill="currentColor" d="M4 12a8 8 0 0 1 8-8v4a4 4 0 0 0-4 4H4z" />
    </svg>
);

const Badge = ({
                   children,
                   variant = "muted",
               }: {
    children: React.ReactNode;
    variant?: "muted" | "info" | "success" | "warning" | "danger";
}) => {
    const cls =
        variant === "success"
            ? "bg-green-100 text-green-700"
            : variant === "warning"
                ? "bg-amber-100 text-amber-700"
                : variant === "danger"
                    ? "bg-red-100 text-red-700"
                    : variant === "info"
                        ? "bg-blue-100 text-blue-700"
                        : "bg-gray-100 text-gray-700";
    return <span className={`inline-flex items-center rounded-full px-2 py-0.5 text-xs ${cls}`}>{children}</span>;
};

const estadoCuotaLabel = (e?: string) => (e === "PAG" ? "Pagada" : e === "CANC" ? "Cancelada" : "Pendiente");
const estadoCuotaVariant = (e?: string) => (e === "PAG" ? "success" : e === "CANC" ? "muted" : "warning");

const estadoPagoLabel = (e?: string) =>
    e === "CONC" ? "Conciliado" : e === "RECH" ? "Rechazado" : e === "ANUL" ? "Anulado" : "Registrado";
const estadoPagoVariant = (e?: string) =>
    e === "CONC" ? "success" : e === "RECH" || e === "ANUL" ? "danger" : "info";

/* ================= Helpers ================= */
function startOfMonth(d = new Date()) { return new Date(d.getFullYear(), d.getMonth(), 1); }
function toISODate(d: Date) {
    const m = d.getMonth() + 1, day = d.getDate();
    return `${d.getFullYear()}-${String(m).padStart(2, "0")}-${String(day).padStart(2, "0")}`;
}
function addDays(d: Date, days: number) { const x = new Date(d); x.setDate(x.getDate() + days); return x; }

function datePresetRange(preset: string): { from?: string; to?: string } {
    const today = new Date();
    switch (preset) {
        case "month":   return { from: toISODate(startOfMonth(today)), to: toISODate(today) };
        case "last30":  return { from: toISODate(addDays(today, -30)), to: toISODate(today) };
        case "quarter": return { from: toISODate(addDays(today, -90)), to: toISODate(today) };
        case "year":    return { from: `${today.getFullYear()}-01-01`, to: toISODate(today) };
        case "all":
        default:        return { from: undefined, to: undefined };
    }
}

const shortMid = (s?: string, left = 10, right = 6) => {
    if (!s) return "—";
    const str = String(s);
    if (str.length <= left + right + 3) return str;
    return `${str.slice(0, left)}…${str.slice(-right)}`;
};

/* ================= View ================= */
export default function ReportesFinanzasView() {
    // Apartado visible
    const [tab, setTab] = useState<Apartado>("deudores");

    // Presets de fechas (solo selects)
    const [preset, setPreset] = useState<"all" | "month" | "last30" | "quarter" | "year">("month");
    const { from, to } = useMemo(() => datePresetRange(preset), [preset]);

    // Filtros comunes
    const [mis, setMis] = useState<"" | "true">("");
    const [bloque, setBloque] = useState<string>("");
    const [piso, setPiso] = useState<string>("");
    const [unidad, setUnidad] = useState<string>("");

    // Opciones (cascada)
    const [bloquesOpt, setBloquesOpt] = useState<Opt[]>([{ value: "", label: "Todos" }]);
    const [pisosOpt, setPisosOpt] = useState<Opt[]>([{ value: "", label: "Todos" }]);
    const [unidadesOpt, setUnidadesOpt] = useState<Opt[]>([{ value: "", label: "Todos" }]);

    // Específicos por apartado
    const [estadoCuota, setEstadoCuota] = useState<"" | "PEND" | "PAG" | "CANC">("");
    const [estadoPago, setEstadoPago] = useState<"" | "REG" | "CONC" | "RECH" | "ANUL">("");
    const [metodo, setMetodo] = useState<"" | "EFECTIVO" | "QR" | "TARJETA" | "TRANSFER">("");
    const [topLimit, setTopLimit] = useState<"5" | "10" | "20">("5");

    // KPIs compactos
    const [loadingKPIs, setLoadingKPIs] = useState(false);
    const [overview, setOverview] = useState<any>(null);
    const [recaudacion, setRecaudacion] = useState<any>(null);
    const [cartera, setCartera] = useState<any>(null);
    const [mora, setMora] = useState<any>(null);

    // Deudores
    const [loadingDeud, setLoadingDeud] = useState(false);
    const [deudores, setDeudores] = useState<any[]>([]);

    // Cuotas
    const [loadingCuotas, setLoadingCuotas] = useState(false);
    const [cuotas, setCuotas] = useState<Row[]>([]);
    const [cPage, setCPage] = useState(1);
    const cPageSize = 10;

    // Pagos
    const [loadingPagos, setLoadingPagos] = useState(false);
    const [pagos, setPagos] = useState<Row[]>([]);
    const [pPage, setPPage] = useState(1);
    const pPageSize = 10;

    // Descargas
    const [downloading, setDownloading] = useState<
        "cuotas-pdf" | "cuotas-xlsx" | "cuotas-docx" | "pagos-pdf" | "pagos-xlsx" | "pagos-docx" |
        "top-pdf" | "top-xlsx" | "top-docx" | null
    >(null);

    // Build filtros comunes para servicios
    const baseFilters: FinanzasFilters = useMemo(
        () => ({
            from, to,
            bloque: bloque || undefined,
            piso: piso || undefined,
            unidad: unidad || undefined,
            mis: mis || undefined,
        }),
        [from, to, bloque, piso, unidad, mis]
    );

    const cuotaFilters: FinanzasFilters = useMemo(
        () => ({ ...baseFilters, estado: estadoCuota || undefined, page: cPage, pageSize: cPageSize }),
        [baseFilters, estadoCuota, cPage]
    );
    const pagoFilters: FinanzasFilters = useMemo(
        () => ({ ...baseFilters, estado: estadoPago || undefined, metodo: metodo || undefined, page: pPage, pageSize: pPageSize }),
        [baseFilters, estadoPago, metodo, pPage]
    );

    // =================== Opciones desde servicios/estructura ===================
    useEffect(() => {
        (async () => {
            try {
                const items = await listBloquesLite();
                const opts: Opt[] = [{ value: "", label: "Todos" }].concat(
                    items.map((b) => ({ value: String(b.id), label: b.label }))
                );
                setBloquesOpt(opts);
            } catch {
                setBloquesOpt([{ value: "", label: "Todos" }]);
            }
        })();
    }, []);

    useEffect(() => {
        (async () => {
            try {
                if (bloque) {
                    const items = await listPisosByBloqueLite(bloque);
                    const opts: Opt[] = [{ value: "", label: "Todos" }].concat(
                        items.map((p) => ({ value: String(p.id), label: p.label }))
                    );
                    setPisosOpt(opts);
                } else {
                    const { items } = await listPisos({ ordering: "bloque,nivel", pageSize: 300 });
                    const opts: Opt[] = [{ value: "", label: "Todos" }].concat(
                        items.map((p: Piso) => ({
                            value: String(p.id),
                            label: `${p.nombre} (nivel ${p.nivel})${p.bloque_nombre ? ` · ${p.bloque_nombre}` : ""}`,
                        }))
                    );
                    setPisosOpt(opts);
                }
            } catch {
                setPisosOpt([{ value: "", label: "Todos" }]);
            } finally {
                setPiso("");   // reset cascada
                setUnidad(""); // reset unidad
            }
        })();
    }, [bloque]);

    useEffect(() => {
        (async () => {
            try {
                const items = await listUnidadesLite(piso ? { piso } : {});
                const opts: Opt[] = [{ value: "", label: "Todos" }].concat(
                    items.map((u) => ({ value: String(u.id), label: u.label }))
                );
                setUnidadesOpt(opts);
            } catch {
                setUnidadesOpt([{ value: "", label: "Todos" }]);
            } finally {
                setUnidad("");
            }
        })();
    }, [piso]);

    // =================== KPIs globales ===================
    useEffect(() => {
        (async () => {
            try {
                setLoadingKPIs(true);
                const [ov, rec, cart, mo] = await Promise.all([
                    getOverview(baseFilters),
                    getRecaudacion(baseFilters),
                    getCartera(baseFilters),
                    getMoraYMultas(baseFilters),
                ]);
                setOverview(ov);
                setRecaudacion(rec);
                setCartera(cart);
                setMora(mo);
            } catch (e: any) {
                toast.error(e?.message || "No se pudieron cargar los KPIs.");
            } finally {
                setLoadingKPIs(false);
            }
        })();
    }, [baseFilters]);

    // =================== Data por apartado ===================
    const reqSeqRef = useRef(0);

    const fetchDeudores = useCallback(async () => {
        const mySeq = ++reqSeqRef.current;
        try {
            setLoadingDeud(true);
            const data = await getTopDeudores({ ...baseFilters, limit: Number(topLimit) });
            if (mySeq !== reqSeqRef.current) return;
            setDeudores(Array.isArray(data) ? data : data?.results ?? data?.rows ?? []);
        } catch (e: any) {
            toast.error(e?.message || "No se pudo cargar Top deudores.");
        } finally {
            if (mySeq === reqSeqRef.current) setLoadingDeud(false);
        }
    }, [baseFilters, topLimit]);

    const fetchCuotas = useCallback(async () => {
        try {
            setLoadingCuotas(true);
            const data = await getCuotas(cuotaFilters);
            setCuotas(Array.isArray(data?.results) ? data.results : []);
        } catch (e: any) {
            toast.error(e?.message || "No se pudieron cargar las cuotas.");
        } finally {
            setLoadingCuotas(false);
        }
    }, [cuotaFilters]);

    const fetchPagos = useCallback(async () => {
        try {
            setLoadingPagos(true);
            const data = await getPagos(pagoFilters);
            setPagos(Array.isArray(data?.results) ? data.results : []);
        } catch (e: any) {
            toast.error(e?.message || "No se pudieron cargar los pagos.");
        } finally {
            setLoadingPagos(false);
        }
    }, [pagoFilters]);

    useEffect(() => {
        if (tab === "deudores") fetchDeudores();
        if (tab === "cuotas") fetchCuotas();
        if (tab === "pagos") fetchPagos();
        // eslint-disable-next-line react-hooks/exhaustive-deps
    }, [tab, fetchDeudores, fetchCuotas, fetchPagos]);

    /* ================= Renders ================= */

    // Barra de filtros (solo selects)
    const FiltersBar = (
        <div className="mt-4 rounded-2xl border p-4">
            <div className="flex items-center gap-2 text-sm text-gray-700">
                <Filter className="h-4 w-4" />
                <span>Filtros</span>
            </div>

            <div className="mt-3 grid gap-3 lg:grid-cols-6 md:grid-cols-3">
                {/* Rango por presets */}
                <div className="rounded-xl border p-3">
                    <div className="flex items-center gap-2 text-sm font-medium text-gray-700">
                        <Calendar className="h-4 w-4" /> Rango
                    </div>
                    <select
                        className="mt-2 w-full rounded-xl border px-3 py-2 text-sm"
                        value={preset}
                        onChange={(e) => { setPreset(e.target.value as any); setCPage(1); setPPage(1); }}
                    >
                        <option value="month">Este mes</option>
                        <option value="last30">Últimos 30 días</option>
                        <option value="quarter">Últimos 90 días</option>
                        <option value="year">Año actual</option>
                        <option value="all">Todo</option>
                    </select>
                    <p className="mt-1 text-[11px] text-gray-500">
                        {from ? `Desde ${from}` : "Sin desde"} • {to ? `Hasta ${to}` : "Sin hasta"}
                    </p>
                </div>

                {/* Bloque */}
                <div className="rounded-xl border p-3">
                    <div className="flex items-center gap-2 text-sm font-medium text-gray-700">
                        <Building2 className="h-4 w-4" /> Bloque
                    </div>
                    <select
                        className="mt-2 w-full rounded-xl border px-3 py-2 text-sm"
                        value={bloque}
                        onChange={(e) => { setBloque(e.target.value); setCPage(1); setPPage(1); }}
                    >
                        {bloquesOpt.map((o) => <option key={o.value} value={o.value}>{o.label}</option>)}
                    </select>
                </div>

                {/* Piso */}
                <div className="rounded-xl border p-3">
                    <div className="flex items-center gap-2 text-sm font-medium text-gray-700">
                        <Layers className="h-4 w-4" /> Piso
                    </div>
                    <select
                        className="mt-2 w-full rounded-xl border px-3 py-2 text-sm"
                        value={piso}
                        onChange={(e) => { setPiso(e.target.value); setCPage(1); setPPage(1); }}
                    >
                        {pisosOpt.map((o) => <option key={o.value} value={o.value}>{o.label}</option>)}
                    </select>
                </div>

                {/* Unidad */}
                <div className="rounded-xl border p-3">
                    <div className="flex items-center gap-2 text-sm font-medium text-gray-700">
                        <Home className="h-4 w-4" /> Unidad
                    </div>
                    <select
                        className="mt-2 w-full rounded-xl border px-3 py-2 text-sm"
                        value={unidad}
                        onChange={(e) => { setUnidad(e.target.value); setCPage(1); setPPage(1); }}
                    >
                        {unidadesOpt.map((o) => <option key={o.value} value={o.value}>{o.label}</option>)}
                    </select>
                </div>

                {/* Mis (opcional) */}
                <div className="rounded-xl border p-3">
                    <div className="text-sm font-medium text-gray-700">Mis datos</div>
                    <select
                        className="mt-2 w-full rounded-xl border px-3 py-2 text-sm"
                        value={mis}
                        onChange={(e) => { setMis(e.target.value as any); setCPage(1); setPPage(1); }}
                    >
                        <option value="">Todos</option>
                        <option value="true">Solo mis unidades</option>
                    </select>
                </div>

                {/* Filtros específicos según tab */}
                {tab === "deudores" && (
                    <div className="rounded-xl border p-3">
                        <div className="text-sm font-medium text-gray-700">Top</div>
                        <select
                            className="mt-2 w-full rounded-xl border px-3 py-2 text-sm"
                            value={topLimit}
                            onChange={(e) => setTopLimit(e.target.value as any)}
                        >
                            <option value="5">Top 5</option>
                            <option value="10">Top 10</option>
                            <option value="20">Top 20</option>
                        </select>
                    </div>
                )}

                {tab === "cuotas" && (
                    <div className="rounded-xl border p-3">
                        <div className="text-sm font-medium text-gray-700">Estado de cuota</div>
                        <select
                            className="mt-2 w-full rounded-xl border px-3 py-2 text-sm"
                            value={estadoCuota}
                            onChange={(e) => { setEstadoCuota(e.target.value as any); setCPage(1); }}
                        >
                            <option value="">Todas</option>
                            <option value="PEND">Pendiente</option>
                            <option value="PAG">Pagada</option>
                            <option value="CANC">Cancelada</option>
                        </select>
                    </div>
                )}

                {tab === "pagos" && (
                    <>
                        <div className="rounded-xl border p-3">
                            <div className="text-sm font-medium text-gray-700">Estado de pago</div>
                            <select
                                className="mt-2 w-full rounded-xl border px-3 py-2 text-sm"
                                value={estadoPago}
                                onChange={(e) => { setEstadoPago(e.target.value as any); setPPage(1); }}
                            >
                                <option value="">Todos</option>
                                <option value="REG">Registrado</option>
                                <option value="CONC">Conciliado</option>
                                <option value="RECH">Rechazado</option>
                                <option value="ANUL">Anulado</option>
                            </select>
                        </div>
                        <div className="rounded-xl border p-3">
                            <div className="text-sm font-medium text-gray-700">Método</div>
                            <select
                                className="mt-2 w-full rounded-xl border px-3 py-2 text-sm"
                                value={metodo}
                                onChange={(e) => { setMetodo(e.target.value as any); setPPage(1); }}
                            >
                                <option value="">Todos</option>
                                <option value="EFECTIVO">Efectivo</option>
                                <option value="QR">QR</option>
                                <option value="TARJETA">Tarjeta</option>
                                <option value="TRANSFER">Transferencia</option>
                            </select>
                        </div>
                    </>
                )}
            </div>
        </div>
    );

    return (
        <div className="mt-6">
            {/* Header */}
            <div className="flex items-center gap-2">
                <div className="rounded-2xl border bg-white p-2 shadow-sm">
                    <FileText className="h-5 w-5" />
                </div>
                <div>
                    <h2 className="text-lg font-semibold">Reportes de finanzas</h2>
                    <p className="text-sm text-gray-600">KPIs, cartera, mora y detalle con exportación</p>
                </div>
            </div>

            {/* Tabs */}
            <div className="mt-3 grid grid-cols-3 gap-2 sm:max-w-xl">
                <button
                    onClick={() => setTab("deudores")}
                    className={`inline-flex items-center justify-center gap-2 rounded-xl border px-3 py-2 text-sm ${tab === "deudores" ? "bg-black text-white" : "hover:bg-gray-50"}`}
                >
                    <Trophy className="h-4 w-4" /> Deudores
                </button>
                <button
                    onClick={() => setTab("cuotas")}
                    className={`inline-flex items-center justify-center gap-2 rounded-xl border px-3 py-2 text-sm ${tab === "cuotas" ? "bg-black text-white" : "hover:bg-gray-50"}`}
                >
                    <ListChecks className="h-4 w-4" /> Cuotas
                </button>
                <button
                    onClick={() => setTab("pagos")}
                    className={`inline-flex items-center justify-center gap-2 rounded-xl border px-3 py-2 text-sm ${tab === "pagos" ? "bg-black text-white" : "hover:bg-gray-50"}`}
                >
                    <CreditCard className="h-4 w-4" /> Pagos
                </button>
            </div>

            {/* Filtros */}
            {FiltersBar}

            {/* Deudores */}
            {tab === "deudores" && (
                <div className="mt-4 rounded-2xl border p-4">
                    <div className="flex items-center justify-between">
                        <div className="text-sm font-medium text-gray-800">Top deudores (Top {topLimit})</div>
                        <div className="flex flex-wrap items-center gap-2">
                            <button
                                onClick={async () => { try { setDownloading("top-pdf");  await downloadTopDeudoresPdf({ ...baseFilters, limit: Number(topLimit) }, { filename: "top-deudores.pdf" }); } finally { setDownloading(null); } }}
                                className="inline-flex items-center gap-2 rounded-xl border px-3 py-2 text-sm hover:bg-black hover:text-white disabled:opacity-50"
                                disabled={!!downloading}
                            >
                                {downloading === "top-pdf" ? <Spinner /> : <Download className="h-4 w-4" />} PDF
                            </button>
                            <button
                                onClick={async () => { try { setDownloading("top-xlsx"); await downloadTopDeudoresXlsx({ ...baseFilters, limit: Number(topLimit) }, { filename: "top-deudores.xlsx" }); } finally { setDownloading(null); } }}
                                className="inline-flex items-center gap-2 rounded-xl border px-3 py-2 text-sm hover:bg-black hover:text-white disabled:opacity-50"
                                disabled={!!downloading}
                            >
                                {downloading === "top-xlsx" ? <Spinner /> : <Download className="h-4 w-4" />} Excel
                            </button>
                            <button
                                onClick={async () => { try { setDownloading("top-docx"); await downloadTopDeudoresDocx({ ...baseFilters, limit: Number(topLimit) }, { filename: "top-deudores.docx" }); } finally { setDownloading(null); } }}
                                className="inline-flex items-center gap-2 rounded-xl border px-3 py-2 text-sm hover:bg-black hover:text-white disabled:opacity-50"
                                disabled={!!downloading}
                            >
                                {downloading === "top-docx" ? <Spinner /> : <Download className="h-4 w-4" />} Word
                            </button>
                        </div>
                    </div>
                    <div className="mt-2 grid gap-2 md:grid-cols-2 xl:grid-cols-3">
                        {loadingDeud ? (
                            <div className="text-sm text-gray-500 inline-flex items-center gap-2"><Spinner /> Cargando…</div>
                        ) : deudores.length > 0 ? (
                            deudores.map((r: any, i: number) => (
                                <div key={i} className="rounded-xl border p-3 text-sm flex items-center justify-between">
                                    <div className="min-w-0">
                                        <div className="truncate font-medium text-gray-900">
                                            {r.unidad_label || `Unidad #${r.unidad ?? "?"}`}
                                        </div>
                                        {(r.bloque || r.piso) && (
                                            <div className="text-xs text-gray-600">
                                                {r.bloque ? `Bloque: ${r.bloque}` : ""}{r.bloque && r.piso ? " · " : ""}{r.piso ? `Piso: ${r.piso}` : ""}
                                            </div>
                                        )}
                                    </div>
                                    <div className="text-right">
                                        <div className="font-semibold">{r.saldo ?? r.saldo_bs ?? r.saldo_total ?? "—"}</div>
                                        {r.num_cuotas ?? r.cuotas ? (
                                            <div className="text-[11px] text-gray-500">cuotas: {r.num_cuotas ?? r.cuotas}</div>
                                        ) : null}
                                    </div>
                                </div>
                            ))
                        ) : (
                            <div className="text-sm text-gray-500">Sin datos para el rango seleccionado.</div>
                        )}
                    </div>
                </div>
            )}

            {/* Cuotas */}
            {tab === "cuotas" && (
                <div className="mt-4 rounded-2xl border p-4">
                    <div className="flex items-center justify-between">
                        <div className="flex items-center gap-2">
                            <ListChecks className="h-4 w-4 text-gray-600" />
                            <div className="text-sm font-medium text-gray-800">Cuotas</div>
                        </div>
                        <div className="flex flex-wrap items-center gap-2">
                            <button
                                onClick={async () => { try { setDownloading("cuotas-pdf"); await downloadCuotasPdf(cuotaFilters, { filename: "cuotas.pdf" }); } finally { setDownloading(null); } }}
                                className="inline-flex items-center gap-2 rounded-xl border px-3 py-2 text-sm hover:bg-black hover:text-white disabled:opacity-50"
                                disabled={!!downloading}
                            >
                                {downloading === "cuotas-pdf" ? <Spinner /> : <Download className="h-4 w-4" />} PDF
                            </button>
                            <button
                                onClick={async () => { try { setDownloading("cuotas-xlsx"); await downloadCuotasXlsx(cuotaFilters, { filename: "cuotas.xlsx" }); } finally { setDownloading(null); } }}
                                className="inline-flex items-center gap-2 rounded-xl border px-3 py-2 text-sm hover:bg-black hover:text-white disabled:opacity-50"
                                disabled={!!downloading}
                            >
                                {downloading === "cuotas-xlsx" ? <Spinner /> : <Download className="h-4 w-4" />} Excel
                            </button>
                            <button
                                onClick={async () => { try { setDownloading("cuotas-docx"); await downloadCuotasDocx(cuotaFilters, { filename: "cuotas.docx" }); } finally { setDownloading(null); } }}
                                className="inline-flex items-center gap-2 rounded-xl border px-3 py-2 text-sm hover:bg-black hover:text-white disabled:opacity-50"
                                disabled={!!downloading}
                            >
                                {downloading === "cuotas-docx" ? <Spinner /> : <Download className="h-4 w-4" />} Word
                            </button>
                        </div>
                    </div>

                    {/* Tabla desktop */}
                    <div className="mt-3 hidden rounded-2xl border md:block">
                        <div className="max-h-[55vh] overflow-y-auto overscroll-contain" style={{ scrollbarGutter: "stable" }}>
                            <table className="w-full table-fixed text-[13px]">
                                <colgroup>
                                    <col className="w-52" />
                                    <col className="w-20" />
                                    <col className="w-24" />
                                    <col className="w-24" />
                                    <col className="w-24" />
                                    <col className="w-24" />
                                    <col className="w-24" />
                                </colgroup>
                                <thead className="sticky top-0 z-10 bg-gray-50 text-left text-gray-600 shadow-sm uppercase tracking-wide">
                                <tr>
                                    <th className="px-2 py-1.5">Unidad</th>
                                    <th className="px-2 py-1.5">Periodo</th>
                                    <th className="px-2 py-1.5">Venc.</th>
                                    <th className="px-2 py-1.5 text-right">Total</th>
                                    <th className="px-2 py-1.5 text-right">Pagado</th>
                                    <th className="px-2 py-1.5 text-right">Saldo</th>
                                    <th className="px-2 py-1.5">Estado</th>
                                </tr>
                                </thead>
                                <tbody>
                                {loadingCuotas ? (
                                    <tr><td colSpan={7} className="px-2 py-4 text-center text-gray-500"><Spinner /> Cargando…</td></tr>
                                ) : cuotas.length === 0 ? (
                                    <tr><td colSpan={7} className="px-2 py-6 text-center text-gray-500">Sin resultados</td></tr>
                                ) : (
                                    cuotas.map((c) => (
                                        <tr key={c.cuota_id ?? c.id} className="border-t">
                                            <td className="px-2 py-1.5 truncate" title={`${c.bloque ?? ""} · ${c.piso ?? ""} · ${c.unidad ?? ""}`}>
                                                {`${c.bloque ?? ""} · ${c.piso ?? ""} · ${c.unidad ?? ""}`}
                                            </td>
                                            <td className="px-2 py-1.5">{String(c.periodo).slice(0, 7)}</td>
                                            <td className="px-2 py-1.5">{String(c.vencimiento).slice(0, 10)}</td>
                                            <td className="px-2 py-1.5 text-right">{c.monto_total}</td>
                                            <td className="px-2 py-1.5 text-right">{c.monto_pagado_acum}</td>
                                            <td className="px-2 py-1.5 text-right">{c.saldo}</td>
                                            <td className="px-2 py-1.5"><Badge variant={estadoCuotaVariant(c.estado)}>{estadoCuotaLabel(c.estado)}</Badge></td>
                                        </tr>
                                    ))
                                )}
                                </tbody>
                            </table>
                        </div>
                    </div>

                    {/* Cards mobile */}
                    <div className="mt-3 grid gap-2 md:hidden">
                        {loadingCuotas ? (
                            <div className="text-sm text-gray-500"><Spinner /> Cargando…</div>
                        ) : cuotas.length === 0 ? (
                            <div className="rounded-2xl border p-4 text-sm text-gray-600">Sin resultados</div>
                        ) : (
                            cuotas.map((c) => (
                                <div key={c.cuota_id ?? c.id} className="rounded-2xl border p-3 text-sm">
                                    <div className="flex items-start justify-between gap-3">
                                        <div className="min-w-0">
                                            <div className="truncate font-semibold text-gray-900">{`${c.bloque ?? ""} · ${c.piso ?? ""} · ${c.unidad ?? ""}`}</div>
                                            <div className="mt-1 text-xs text-gray-600">
                                                {String(c.periodo).slice(0, 7)} • vence {String(c.vencimiento).slice(0, 10)}
                                            </div>
                                            <div className="mt-1 flex flex-wrap gap-2 text-xs">
                                                <Badge>Tot {c.monto_total}</Badge>
                                                <Badge>Pag {c.monto_pagado_acum}</Badge>
                                                <Badge variant={/* saldo es string, no comparo numérico */ "warning"}>Sal {c.saldo}</Badge>
                                            </div>
                                        </div>
                                        <Badge variant={estadoCuotaVariant(c.estado)}>{estadoCuotaLabel(c.estado)}</Badge>
                                    </div>
                                </div>
                            ))
                        )}
                    </div>

                    {/* paginación simple cuotas */}
                    <div className="mt-3 flex items-center justify-end gap-2">
                        <button
                            className="rounded-xl border px-3 py-1 text-sm disabled:opacity-50"
                            onClick={() => setCPage((p) => Math.max(1, p - 1))}
                            disabled={cPage <= 1}
                        >
                            Anterior
                        </button>
                        <div className="text-xs text-gray-600">Pág. {cPage}</div>
                        <button
                            className="rounded-xl border px-3 py-1 text-sm"
                            onClick={() => setCPage((p) => p + 1)}
                        >
                            Siguiente
                        </button>
                    </div>
                </div>
            )}

            {/* Pagos */}
            {tab === "pagos" && (
                <div className="mt-4 rounded-2xl border p-4">
                    <div className="flex items-center justify-between">
                        <div className="flex items-center gap-2">
                            <CreditCard className="h-4 w-4 text-gray-600" />
                            <div className="text-sm font-medium text-gray-800">Pagos</div>
                        </div>
                        <div className="flex flex-wrap items-center gap-2">
                            <button
                                onClick={async () => { try { setDownloading("pagos-pdf"); await downloadPagosPdf(pagoFilters, { filename: "pagos.pdf" }); } finally { setDownloading(null); } }}
                                className="inline-flex items-center gap-2 rounded-xl border px-3 py-2 text-sm hover:bg-black hover:text-white disabled:opacity-50"
                                disabled={!!downloading}
                            >
                                {downloading === "pagos-pdf" ? <Spinner /> : <Download className="h-4 w-4" />} PDF
                            </button>
                            <button
                                onClick={async () => { try { setDownloading("pagos-xlsx"); await downloadPagosXlsx(pagoFilters, { filename: "pagos.xlsx" }); } finally { setDownloading(null); } }}
                                className="inline-flex items-center gap-2 rounded-xl border px-3 py-2 text-sm hover:bg-black hover:text-white disabled:opacity-50"
                                disabled={!!downloading}
                            >
                                {downloading === "pagos-xlsx" ? <Spinner /> : <Download className="h-4 w-4" />} Excel
                            </button>
                            <button
                                onClick={async () => { try { setDownloading("pagos-docx"); await downloadPagosDocx(pagoFilters, { filename: "pagos.docx" }); } finally { setDownloading(null); } }}
                                className="inline-flex items-center gap-2 rounded-xl border px-3 py-2 text-sm hover:bg-black hover:text-white disabled:opacity-50"
                                disabled={!!downloading}
                            >
                                {downloading === "pagos-docx" ? <Spinner /> : <Download className="h-4 w-4" />} Word
                            </button>
                        </div>
                    </div>

                    {/* Tabla desktop */}
                    <div className="mt-3 hidden rounded-2xl border md:block">
                        <div className="max-h-[55vh] overflow-y-auto overscroll-contain" style={{ scrollbarGutter: "stable" }}>
                            <table className="w-full table-fixed text-[13px]">
                                <colgroup>
                                    <col className="w-40" />
                                    <col className="w-24" />
                                    <col className="w-28" />
                                    <col className="w-28" />
                                    <col className="w-72" />
                                </colgroup>
                                <thead className="sticky top-0 z-10 bg-gray-50 text-left text-gray-600 shadow-sm uppercase tracking-wide">
                                <tr>
                                    <th className="px-2 py-1.5">Fecha</th>
                                    <th className="px-2 py-1.5 text-right">Monto</th>
                                    <th className="px-2 py-1.5">Método</th>
                                    <th className="px-2 py-1.5">Estado</th>
                                    <th className="px-2 py-1.5">Referencia</th>
                                </tr>
                                </thead>
                                <tbody>
                                {loadingPagos ? (
                                    <tr><td colSpan={5} className="px-2 py-4 text-center text-gray-500"><Spinner /> Cargando…</td></tr>
                                ) : pagos.length === 0 ? (
                                    <tr><td colSpan={5} className="px-2 py-6 text-center text-gray-500">Sin resultados</td></tr>
                                ) : (
                                    pagos.map((p) => (
                                        <tr key={p.pago_id ?? p.id} className="border-t">
                                            <td className="px-2 py-1.5 whitespace-nowrap">
                                                {new Date(p.fecha).toLocaleString(undefined, { day: "2-digit", month: "2-digit", year: "2-digit", hour: "2-digit", minute: "2-digit" })}
                                            </td>
                                            <td className="px-2 py-1.5 whitespace-nowrap text-right font-medium text-gray-900">{p.monto}</td>
                                            <td className="px-2 py-1.5 whitespace-nowrap">{p.metodo}</td>
                                            <td className="px-2 py-1.5 whitespace-nowrap">
                                                <Badge variant={estadoPagoVariant(p.estado)}>{estadoPagoLabel(p.estado)}</Badge>
                                            </td>
                                            <td className="px-2 py-1.5">
                                                <div className="truncate whitespace-nowrap" title={p.referencia || ""}>
                                                    {shortMid(p.referencia, 18, 8)}
                                                </div>
                                            </td>
                                        </tr>
                                    ))
                                )}
                                </tbody>
                            </table>
                        </div>
                    </div>

                    {/* Cards mobile */}
                    <div className="mt-3 grid gap-2 md:hidden">
                        {loadingPagos ? (
                            <div className="text-sm text-gray-500"><Spinner /> Cargando…</div>
                        ) : pagos.length === 0 ? (
                            <div className="rounded-2xl border p-4 text-sm text-gray-600">Sin resultados</div>
                        ) : (
                            pagos.map((p) => (
                                <div key={p.pago_id ?? p.id} className="rounded-2xl border p-3 text-sm">
                                    <div className="flex items-start justify-between gap-3">
                                        <div className="min-w-0">
                                            <div className="text-xs text-gray-600">
                                                {new Date(p.fecha).toLocaleString()}
                                            </div>
                                            <div className="mt-1 flex flex-wrap gap-2 text-xs">
                                                <Badge variant="muted">{p.metodo}</Badge>
                                                <Badge variant={estadoPagoVariant(p.estado)}>{estadoPagoLabel(p.estado)}</Badge>
                                            </div>
                                            <div className="mt-1 text-xs text-gray-700">
                                                Ref: {shortMid(p.referencia, 16, 6)}
                                            </div>
                                        </div>
                                        <div className="text-right font-semibold">{p.monto}</div>
                                    </div>
                                </div>
                            ))
                        )}
                    </div>

                    {/* Paginación */}
                    <div className="mt-3 flex items-center justify-end gap-2">
                        <button
                            className="rounded-xl border px-3 py-1 text-sm disabled:opacity-50"
                            onClick={() => setPPage((p) => Math.max(1, p - 1))}
                            disabled={pPage <= 1}
                        >
                            Anterior
                        </button>
                        <div className="text-xs text-gray-600">Pág. {pPage}</div>
                        <button
                            className="rounded-xl border px-3 py-1 text-sm"
                            onClick={() => setPPage((p) => p + 1)}
                        >
                            Siguiente
                        </button>
                    </div>
                </div>
            )}

            {/* Notas */}
            <div className="mt-3 text-xs text-gray-600">
                <ul className="list-disc pl-5 space-y-1">
                    <li>Usa los tabs para cambiar entre Deudores, Cuotas y Pagos.</li>
                    <li>Todos los filtros son selects; las fechas usan presets de rango.</li>
                    <li>Las exportaciones respetan los filtros visibles del apartado.</li>
                </ul>
            </div>
        </div>
    );
}
