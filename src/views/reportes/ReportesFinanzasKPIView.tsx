// src/views/reportes/ReportesFinanzasKPIView.tsx
import { useEffect, useMemo, useState } from "react";
import { toast } from "sonner";
import { BarChart3, PieChart, Filter, Calendar, Building2, Layers, Home, LineChart, Download } from "lucide-react";

import {
    getRecaudacion,
    getCartera,
    getMoraYMultas,
    type FinanzasFilters,
    // 🔽 Descargas
    downloadRecaudacionPdf,
    downloadRecaudacionXlsx,
    downloadRecaudacionDocx,
    downloadCarteraPdf,
    downloadCarteraXlsx,
    downloadCarteraDocx,
    downloadMoraMultasPdf,
    downloadMoraMultasXlsx,
    downloadMoraMultasDocx,
} from "../../services/reportsFinanzas";

import {
    listBloquesLite,
    listPisos,
    listPisosByBloqueLite,
    listUnidadesLite,
    type Piso,
} from "../../services/estructura";

/* ================= UI bits ================= */
const Spinner = () => (
    <svg className="h-4 w-4 animate-spin" viewBox="0 0 24 24" aria-hidden="true">
        <circle className="opacity-25" cx="12" cy="12" r="10" stroke="currentColor" strokeWidth="4" />
        <path className="opacity-75" fill="currentColor" d="M4 12a8 8 0 0 1 8-8v4a4 4 0 0 0-4 4H4z" />
    </svg>
);

const Card = ({ children }: { children: React.ReactNode }) => (
    <div className="rounded-2xl border p-4">{children}</div>
);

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

type Opt = { value: string; label: string };
type Seccion = "recaudacion" | "cartera" | "mora";

/* ================= View ================= */
export default function ReportesFinanzasKPIView() {
    // sección elegida (select)
    const [sec, setSec] = useState<Seccion>("recaudacion");

    // presets de fechas
    const [preset, setPreset] = useState<"all" | "month" | "last30" | "quarter" | "year">("month");
    const { from, to } = useMemo(() => datePresetRange(preset), [preset]);

    // filtros comunes
    const [mis, setMis] = useState<"" | "true">("");
    const [bloque, setBloque] = useState<string>("");
    const [piso, setPiso] = useState<string>("");
    const [unidad, setUnidad] = useState<string>("");

    // opciones
    const [bloquesOpt, setBloquesOpt] = useState<Opt[]>([{ value: "", label: "Todos" }]);
    const [pisosOpt, setPisosOpt] = useState<Opt[]>([{ value: "", label: "Todos" }]);
    const [unidadesOpt, setUnidadesOpt] = useState<Opt[]>([{ value: "", label: "Todos" }]);

    // data
    const [loading, setLoading] = useState(false);
    const [recaudacion, setRecaudacion] = useState<any>(null);   // { por_mes: [{month,total}], por_metodo: [{metodo,total}] }
    const [cartera, setCartera] = useState<any>(null);           // { no_vencido, d0_30, d31_60, d61_90, d90_plus }
    const [moraMultas, setMoraMultas] = useState<any>(null);     // { mora_por_mes: [...], multas_por_tipo: [...] }

    // descargas
    const [downloading, setDownloading] = useState<
        | "recaud-pdf" | "recaud-xlsx" | "recaud-docx"
        | "cart-pdf"   | "cart-xlsx"   | "cart-docx"
        | "mora-pdf"   | "mora-xlsx"   | "mora-docx"
        | null
    >(null);

    // build filtros
    const filters: FinanzasFilters = useMemo(() => ({
        from, to,
        bloque: bloque || undefined,
        piso: piso || undefined,
        unidad: unidad || undefined,
        mis: mis || undefined,
    }), [from, to, bloque, piso, unidad, mis]);

    /* ======= opciones: bloques / pisos / unidades ======= */
    useEffect(() => {
        (async () => {
            try {
                const items = await listBloquesLite();
                const opts: Opt[] = [{ value: "", label: "Todos" }].concat(items.map(b => ({ value: String(b.id), label: b.label })));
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
                    const opts: Opt[] = [{ value: "", label: "Todos" }].concat(items.map(p => ({ value: String(p.id), label: p.label })));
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
                setPiso("");
                setUnidad("");
            }
        })();
    }, [bloque]);

    useEffect(() => {
        (async () => {
            try {
                const items = await listUnidadesLite(piso ? { piso } : {});
                const opts: Opt[] = [{ value: "", label: "Todos" }].concat(items.map(u => ({ value: String(u.id), label: u.label })));
                setUnidadesOpt(opts);
            } catch {
                setUnidadesOpt([{ value: "", label: "Todos" }]);
            } finally {
                setUnidad("");
            }
        })();
    }, [piso]);

    /* ======= carga de datos por sección ======= */
    useEffect(() => {
        (async () => {
            try {
                setLoading(true);
                if (sec === "recaudacion") {
                    const rec = await getRecaudacion(filters);
                    setRecaudacion(rec);
                } else if (sec === "cartera") {
                    const cart = await getCartera(filters);
                    setCartera(cart);
                } else {
                    const mm = await getMoraYMultas(filters);
                    setMoraMultas(mm);
                }
            } catch (e: any) {
                toast.error(e?.message || "No se pudo cargar la información.");
            } finally {
                setLoading(false);
            }
        })();
    }, [sec, filters]);

    /* ======= filtros UI ======= */
    const FiltersBar = (
        <Card>
            <div className="flex items-center gap-2 text-sm text-gray-700">
                <Filter className="h-4 w-4" />
                <span>Filtros</span>
            </div>
            <div className="mt-3 grid gap-3 lg:grid-cols-6 md:grid-cols-3">
                {/* Sección */}
                <div className="rounded-xl border p-3">
                    <div className="text-sm font-medium text-gray-700">Sección</div>
                    <select
                        className="mt-2 w-full rounded-xl border px-3 py-2 text-sm"
                        value={sec}
                        onChange={(e) => { setSec(e.target.value as Seccion); }}
                    >
                        <option value="recaudacion">Recaudación</option>
                        <option value="cartera">Cartera</option>
                        <option value="mora">Mora & Multas</option>
                    </select>
                </div>

                {/* Rango */}
                <div className="rounded-xl border p-3">
                    <div className="flex items-center gap-2 text-sm font-medium text-gray-700">
                        <Calendar className="h-4 w-4" /> Rango
                    </div>
                    <select
                        className="mt-2 w-full rounded-xl border px-3 py-2 text-sm"
                        value={preset}
                        onChange={(e) => { setPreset(e.target.value as any); }}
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
                        onChange={(e) => setBloque(e.target.value)}
                    >
                        {bloquesOpt.map(o => <option key={o.value} value={o.value}>{o.label}</option>)}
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
                        onChange={(e) => setPiso(e.target.value)}
                    >
                        {pisosOpt.map(o => <option key={o.value} value={o.value}>{o.label}</option>)}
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
                        onChange={(e) => setUnidad(e.target.value)}
                    >
                        {unidadesOpt.map(o => <option key={o.value} value={o.value}>{o.label}</option>)}
                    </select>
                </div>

                {/* Mis */}
                <div className="rounded-xl border p-3">
                    <div className="text-sm font-medium text-gray-700">Mis datos</div>
                    <select
                        className="mt-2 w-full rounded-xl border px-3 py-2 text-sm"
                        value={mis}
                        onChange={(e) => setMis(e.target.value as any)}
                    >
                        <option value="">Todos</option>
                        <option value="true">Solo mis unidades</option>
                    </select>
                </div>
            </div>
        </Card>
    );

    /* ======= helpers de descarga ======= */
    const Btn = ({
                     onClick, label, activeKey,
                 }: { onClick: () => Promise<void>; label: string; activeKey: NonNullable<typeof downloading> }) => (
        <button
            onClick={async () => { try { setDownloading(activeKey); await onClick(); } catch (e: any) { toast.error(e?.message || "Error al descargar"); } finally { setDownloading(null); } }}
            className="inline-flex items-center gap-2 rounded-xl border px-3 py-2 text-sm hover:bg-black hover:text-white disabled:opacity-50"
            disabled={!!downloading}
        >
            {downloading === activeKey ? <Spinner /> : <Download className="h-4 w-4" />} {label}
        </button>
    );

    /* ======= secciones ======= */

    const Recaudacion = () => (
        <Card>
            <div className="flex items-center justify-between">
                <div className="flex items-center gap-2 text-sm font-medium text-gray-800">
                    <BarChart3 className="h-4 w-4" /> Recaudación
                </div>
                <div className="flex flex-wrap items-center gap-2">
                    <Btn activeKey="recaud-pdf"  label="PDF"   onClick={() => downloadRecaudacionPdf(filters, { filename: "recaudacion.pdf" })} />
                    <Btn activeKey="recaud-xlsx" label="Excel" onClick={() => downloadRecaudacionXlsx(filters, { filename: "recaudacion.xlsx" })} />
                    <Btn activeKey="recaud-docx" label="Word"  onClick={() => downloadRecaudacionDocx(filters, { filename: "recaudacion.docx" })} />
                </div>
            </div>

            {loading ? (
                <div className="mt-3 text-sm text-gray-500 flex items-center gap-2"><Spinner/> Cargando…</div>
            ) : !recaudacion ? (
                <div className="mt-3 text-sm text-gray-500">Sin datos</div>
            ) : (
                <div className="mt-3 grid gap-3 md:grid-cols-2">
                    <div className="rounded-2xl border p-3">
                        <div className="flex items-center gap-2 text-sm font-medium text-gray-700">
                            <LineChart className="h-4 w-4" /> Por mes
                        </div>
                        <table className="mt-2 w-full text-sm">
                            <thead className="text-gray-600">
                            <tr><th className="text-left py-1">Mes</th><th className="text-right py-1">Total</th></tr>
                            </thead>
                            <tbody>
                            {(recaudacion?.por_mes ?? []).map((r: any) => (
                                <tr key={r.month} className="border-t">
                                    <td className="py-1">{r.month}</td>
                                    <td className="py-1 text-right">{r.total}</td>
                                </tr>
                            ))}
                            </tbody>
                        </table>
                    </div>

                    <div className="rounded-2xl border p-3">
                        <div className="flex items-center gap-2 text-sm font-medium text-gray-700">
                            <PieChart className="h-4 w-4" /> Por método
                        </div>
                        <table className="mt-2 w-full text-sm">
                            <thead className="text-gray-600">
                            <tr><th className="text-left py-1">Método</th><th className="text-right py-1">Total</th></tr>
                            </thead>
                            <tbody>
                            {(recaudacion?.por_metodo ?? []).map((r: any) => (
                                <tr key={r.metodo} className="border-t">
                                    <td className="py-1">{r.metodo}</td>
                                    <td className="py-1 text-right">{r.total}</td>
                                </tr>
                            ))}
                            </tbody>
                        </table>
                    </div>
                </div>
            )}
        </Card>
    );

    const Cartera = () => (
        <Card>
            <div className="flex items-center justify-between">
                <div className="flex items-center gap-2 text-sm font-medium text-gray-800">
                    <BarChart3 className="h-4 w-4" /> Cartera vencida (aging)
                </div>
                <div className="flex flex-wrap items-center gap-2">
                    <Btn activeKey="cart-pdf"  label="PDF"   onClick={() => downloadCarteraPdf(filters, { filename: "cartera-aging.pdf" })} />
                    <Btn activeKey="cart-xlsx" label="Excel" onClick={() => downloadCarteraXlsx(filters, { filename: "cartera-aging.xlsx" })} />
                    <Btn activeKey="cart-docx" label="Word"  onClick={() => downloadCarteraDocx(filters, { filename: "cartera-aging.docx" })} />
                </div>
            </div>

            {loading ? (
                <div className="mt-3 text-sm text-gray-500 flex items-center gap-2"><Spinner/> Cargando…</div>
            ) : !cartera ? (
                <div className="mt-3 text-sm text-gray-500">Sin datos</div>
            ) : (
                <div className="mt-3 overflow-x-auto">
                    <table className="w-full text-sm">
                        <thead className="text-gray-600">
                        <tr>
                            <th className="text-left py-1">No vencido</th>
                            <th className="text-left py-1">0-30</th>
                            <th className="text-left py-1">31-60</th>
                            <th className="text-left py-1">61-90</th>
                            <th className="text-left py-1">&gt; 90</th>
                        </tr>
                        </thead>
                        <tbody>
                        <tr className="border-t">
                            <td className="py-1">{cartera.no_vencido}</td>
                            <td className="py-1">{cartera.d0_30}</td>
                            <td className="py-1">{cartera.d31_60}</td>
                            <td className="py-1">{cartera.d61_90}</td>
                            <td className="py-1">{cartera.d90_plus}</td>
                        </tr>
                        </tbody>
                    </table>
                </div>
            )}
        </Card>
    );

    const MoraYMultas = () => (
        <Card>
            <div className="flex items-center justify-between">
                <div className="flex items-center gap-2 text-sm font-medium text-gray-800">
                    <BarChart3 className="h-4 w-4" /> Mora & Multas
                </div>
                <div className="flex flex-wrap items-center gap-2">
                    <Btn activeKey="mora-pdf"  label="PDF"   onClick={() => downloadMoraMultasPdf(filters, { filename: "mora-multas.pdf" })} />
                    <Btn activeKey="mora-xlsx" label="Excel" onClick={() => downloadMoraMultasXlsx(filters, { filename: "mora-multas.xlsx" })} />
                    <Btn activeKey="mora-docx" label="Word"  onClick={() => downloadMoraMultasDocx(filters, { filename: "mora-multas.docx" })} />
                </div>
            </div>

            {loading ? (
                <div className="mt-3 text-sm text-gray-500 flex items-center gap-2"><Spinner/> Cargando…</div>
            ) : !moraMultas ? (
                <div className="mt-3 text-sm text-gray-500">Sin datos</div>
            ) : (
                <div className="mt-3 grid gap-3 md:grid-cols-2">
                    <div className="rounded-2xl border p-3">
                        <div className="text-sm font-medium text-gray-700">Mora por mes</div>
                        <table className="mt-2 w-full text-sm">
                            <thead className="text-gray-600">
                            <tr><th className="text-left py-1">Mes</th><th className="text-right py-1">Total</th></tr>
                            </thead>
                            <tbody>
                            {(moraMultas?.mora_por_mes ?? []).map((r: any) => (
                                <tr key={r.month} className="border-t">
                                    <td className="py-1">{r.month}</td>
                                    <td className="py-1 text-right">{r.total}</td>
                                </tr>
                            ))}
                            </tbody>
                        </table>
                    </div>

                    <div className="rounded-2xl border p-3">
                        <div className="text-sm font-medium text-gray-700">Multas por tipo</div>
                        <table className="mt-2 w-full text-sm">
                            <thead className="text-gray-600">
                            <tr>
                                <th className="text-left py-1">Tipo</th>
                                <th className="text-right py-1">Cantidad</th>
                                <th className="text-right py-1">Total</th>
                            </tr>
                            </thead>
                            <tbody>
                            {(moraMultas?.multas_por_tipo ?? []).map((r: any) => (
                                <tr key={r.tipo_id} className="border-t">
                                    <td className="py-1">{r.tipo}</td>
                                    <td className="py-1 text-right">{r.count}</td>
                                    <td className="py-1 text-right">{r.total}</td>
                                </tr>
                            ))}
                            </tbody>
                        </table>
                    </div>
                </div>
            )}
        </Card>
    );

    return (
        <div className="mt-6">
            {/* Header */}
            <div className="flex items-center gap-2">
                <div className="rounded-2xl border bg-white p-2 shadow-sm">
                    <BarChart3 className="h-5 w-5" />
                </div>
                <div>
                    <h2 className="text-lg font-semibold">KPIs de finanzas</h2>
                    <p className="text-sm text-gray-600">Recaudación, Cartera y Mora & Multas</p>
                </div>
            </div>

            {/* Filtros */}
            <div className="mt-4">{FiltersBar}</div>

            {/* Sección activa */}
            <div className="mt-4">
                {sec === "recaudacion" && <Recaudacion />}
                {sec === "cartera" && <Cartera />}
                {sec === "mora" && <MoraYMultas />}
            </div>

            {/* Notas */}
            <div className="mt-3 text-xs text-gray-600">
                <ul className="list-disc pl-5 space-y-1">
                    <li>Usa el selector “Sección” para alternar entre Recaudación, Cartera y Mora & Multas.</li>
                    <li>Los filtros de bloque/piso/unidad y el rango aplican a todas las secciones.</li>
                    <li>Las descargas respetan los filtros actuales de la sección.</li>
                </ul>
            </div>
        </div>
    );
}
