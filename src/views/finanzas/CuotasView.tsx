// src/views/finanzas/CuotasView.tsx
import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { toast } from "sonner";
import { listCuotas, getCuota, type Cuota, type CuotaItem } from "../../services/cuotas";

/* ================= Helpers comunes ================= */
function useDebouncedValue<T>(value: T, delay = 300) {
    const [debounced, setDebounced] = useState(value);
    useEffect(() => {
        const id = setTimeout(() => setDebounced(value), delay);
        return () => clearTimeout(id);
    }, [value, delay]);
    return debounced;
}

const Spinner = () => (
    <svg className="h-4 w-4 animate-spin" viewBox="0 0 24 24">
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

/* ================= Utils ================= */
const estadoBadge = (e: Cuota["estado"]) =>
    e === "PAG" ? <Badge variant="success">Pagada</Badge> : e === "CANC" ? <Badge variant="muted">Cancelada</Badge> : <Badge variant="warning">Pendiente</Badge>;

const tipoItemPill = (t: CuotaItem["tipo"]) =>
    t === "EXPENSA" ? <Badge variant="info">Expensa</Badge> : t === "MULTA" ? <Badge variant="danger">Multa</Badge> : <Badge variant="muted">Ajuste</Badge>;

/* ================= Vista ================= */
export default function CuotasView() {
    // Filtros / orden / paginación
    const [q, setQ] = useState("");
    const [estado, setEstado] = useState<"" | "PEND" | "PAG" | "CANC">("");
    const [ordering, setOrdering] = useState<"periodo" | "-periodo" | "vencimiento" | "-vencimiento" | "saldo" | "-saldo">("-vencimiento");
    const [page, setPage] = useState(1);
    const [pageSize] = useState(10);
    const [total, setTotal] = useState(0);

    const qDebounced = useDebouncedValue(q, 300);

    // Datos
    const [items, setItems] = useState<Cuota[]>([]);
    const [loading, setLoading] = useState(true);
    const [error, setError] = useState<string | null>(null);

    // Modal detalle
    const [detailId, setDetailId] = useState<number | null>(null);
    const [detailLoading, setDetailLoading] = useState(false);
    const [detail, setDetail] = useState<Cuota | null>(null);

    const reqSeqRef = useRef(0);
    const totalPages = useMemo(() => Math.max(1, Math.ceil(total / pageSize)), [total, pageSize]);

    /* ---------- fetch lista cuotas ---------- */
    const fetchList = useCallback(async () => {
        const mySeq = ++reqSeqRef.current;
        try {
            setLoading(true);
            const { items, total } = await listCuotas({
                search: qDebounced || undefined,
                estado: (estado || undefined) as any,
                ordering,
                page,
                pageSize,
            });
            if (mySeq !== reqSeqRef.current) return;
            setItems(items ?? []);
            setTotal(Number(total ?? 0));
            setError(null);
        } catch (e: any) {
            if (mySeq !== reqSeqRef.current) return;
            const msg = e?.message || "Error cargando cuotas";
            setError(msg);
            toast.error(msg);
        } finally {
            if (mySeq === reqSeqRef.current) setLoading(false);
        }
    }, [qDebounced, estado, ordering, page, pageSize]);

    useEffect(() => {
        fetchList();
    }, [fetchList]);

    /* ---------- abrir detalle ---------- */
    const openDetail = async (id: number) => {
        setDetail(null);
        setDetailId(id);
        setDetailLoading(true);
        try {
            const c = await getCuota(id);
            setDetail(c);
        } catch (e: any) {
            toast.error(e?.message || "No se pudo cargar el detalle");
            setDetailId(null);
        } finally {
            setDetailLoading(false);
        }
    };

    /* ============== Render ============== */
    return (
        <div className="mt-6">
            {/* Toolbar & filtros */}
            <div className="flex flex-col gap-3 sm:flex-row sm:items-end sm:justify-between">
                <div className="grid w-full grid-cols-1 gap-2 sm:w-auto sm:grid-cols-3">
                    {/* search */}
                    <div className="relative">
            <span className="pointer-events-none absolute left-3 top-1/2 -translate-y-1/2 text-gray-400">
              <svg className="h-4 w-4" viewBox="0 0 24 24" fill="none" stroke="currentColor">
                <circle cx="11" cy="11" r="7" strokeWidth="1.5" />
                <path d="M21 21l-3.6-3.6" strokeWidth="1.5" />
              </svg>
            </span>
                        <input
                            value={q}
                            onChange={(e) => {
                                setQ(e.target.value);
                                setPage(1);
                            }}
                            placeholder="Buscar por unidad, bloque/piso, periodo…"
                            className="w-full rounded-2xl border px-10 py-2 text-sm outline-none focus:ring-2 focus:ring-black/10"
                        />
                    </div>

                    {/* estado */}
                    <select
                        value={estado}
                        onChange={(e) => {
                            setEstado(e.target.value as "" | "PEND" | "PAG" | "CANC");
                            setPage(1);
                        }}
                        className="w-full rounded-2xl border px-3 py-2 text-sm outline-none focus:ring-2 focus:ring-black/10"
                        title="Estado"
                    >
                        <option value="">Todos</option>
                        <option value="PEND">Pendientes</option>
                        <option value="PAG">Pagadas</option>
                        <option value="CANC">Canceladas</option>
                    </select>

                    {/* ordering */}
                    <select
                        value={ordering}
                        onChange={(e) => {
                            setOrdering(e.target.value as any);
                            setPage(1);
                        }}
                        className="w-full rounded-2xl border px-3 py-2 text-sm outline-none focus:ring-2 focus:ring-black/10"
                        title="Ordenar por"
                    >
                        <option value="-vencimiento">Vencimiento (más reciente)</option>
                        <option value="vencimiento">Vencimiento (más antiguo)</option>
                        <option value="-periodo">Periodo (más reciente)</option>
                        <option value="periodo">Periodo (más antiguo)</option>
                        <option value="-saldo">Saldo (desc)</option>
                        <option value="saldo">Saldo (asc)</option>
                    </select>
                </div>

                <div className="flex items-center gap-2">
                    <Badge>{total} cuotas</Badge>
                    <button
                        onClick={() => fetchList()}
                        className="inline-flex items-center gap-2 rounded-2xl border px-3 py-2 text-sm font-medium transition hover:bg-black hover:text-white"
                    >
                        <svg className="h-4 w-4" viewBox="0 0 24 24" fill="none" stroke="currentColor">
                            <path d="M4 4v6h6M20 20v-6h-6M20 10A8 8 0 0 0 6.3 6.3M4 14A8 8 0 0 0 17.7 17.7" strokeWidth="1.5" />
                        </svg>
                        Actualizar
                    </button>
                </div>
            </div>

            {/* Tabla / Cards */}
            <div className="mt-4">
                {loading ? (
                    <div className="flex items-center gap-2 text-sm text-gray-500">
                        <Spinner /> Cargando cuotas…
                    </div>
                ) : error ? (
                    <div className="text-sm text-red-600">Error: {error}</div>
                ) : items.length === 0 ? (
                    <div className="rounded-2xl border p-6 text-sm text-gray-600">No hay cuotas.</div>
                ) : (
                    <>
                        {/* Desktop table */}
                        <div className="hidden rounded-2xl border md:block">
                            <div className="max-h=[60vh] overflow-y-auto overscroll-contain" style={{ scrollbarGutter: "stable" }}>
                                <table className="w-full text-sm">
                                    <thead className="sticky top-0 z-10 bg-gray-50 text-left text-gray-600 shadow-sm">
                                    <tr>
                                        <th className="px-4 py-2">Unidad</th>
                                        <th className="px-4 py-2">Periodo</th>
                                        <th className="px-4 py-2">Vencimiento</th>
                                        <th className="px-4 py-2">Estado</th>
                                        <th className="px-4 py-2 text-right">Total</th>
                                        <th className="px-4 py-2 text-right">Pagado</th>
                                        <th className="px-4 py-2 text-right">Saldo</th>
                                        <th className="px-4 py-2">Mora</th>
                                        <th className="w-48 px-4 py-2 text-right">Acciones</th>
                                    </tr>
                                    </thead>
                                    <tbody>
                                    {items.map((c) => (
                                        <tr key={c.id} className="border-t">
                                            <td className="px-4 py-2 font-medium text-gray-900 truncate max-w-[20rem]" title={c.unidad_label || ""}>
                                                {c.unidad_label || `${c.bloque_nombre || ""} · ${c.piso_nombre || ""} · ${c.unidad_numero || ""}`}
                                            </td>
                                            <td className="px-4 py-2">{c.periodo?.slice(0, 7)}</td>
                                            <td className="px-4 py-2">{c.vencimiento?.slice(0, 10)}</td>
                                            <td className="px-4 py-2">{estadoBadge(c.estado)}</td>
                                            <td className="px-4 py-2 text-right">{c.monto_total}</td>
                                            <td className="px-4 py-2 text-right">{c.monto_pagado_acum}</td>
                                            <td className="px-4 py-2 text-right">{c.saldo}</td>
                                            <td className="px-4 py-2">{c.en_mora ? <Badge variant="danger">En mora</Badge> : <Badge variant="muted">Al día</Badge>}</td>
                                            <td className="px-4 py-2">
                                                <div className="flex justify-end">
                                                    <button
                                                        className="rounded-xl border px-3 py-1 text-sm hover:bg-black hover:text-white"
                                                        onClick={() => openDetail(c.id)}
                                                    >
                                                        Ver detalle
                                                    </button>
                                                </div>
                                            </td>
                                        </tr>
                                    ))}
                                    </tbody>
                                </table>
                            </div>
                        </div>

                        {/* Mobile cards */}
                        <div className="grid gap-2 md:hidden">
                            {items.map((c) => (
                                <div key={c.id} className="rounded-2xl border p-3">
                                    <div className="flex items-start justify-between gap-3">
                                        <div className="min-w-0">
                                            <div className="truncate text-sm font-semibold text-gray-900">
                                                {c.unidad_label || `${c.bloque_nombre || ""} · ${c.piso_nombre || ""} · ${c.unidad_numero || ""}`}
                                            </div>
                                            <div className="mt-1 text-xs text-gray-600">
                                                <span className="mr-2">Periodo: {c.periodo?.slice(0, 7)}</span>
                                                <span>Vence: {c.vencimiento?.slice(0, 10)}</span>
                                            </div>
                                            <div className="mt-1 flex flex-wrap items-center gap-2 text-xs">
                                                {estadoBadge(c.estado)}
                                                {c.en_mora ? <Badge variant="danger">Mora</Badge> : <Badge variant="muted">Al día</Badge>}
                                                <Badge variant="muted">Total: {c.monto_total}</Badge>
                                                <Badge variant="muted">Saldo: {c.saldo}</Badge>
                                            </div>
                                        </div>
                                        <div className="flex flex-col items-end gap-1 text-xs">
                                            <button className="rounded-xl border px-3 py-1 hover:bg-black hover:text-white" onClick={() => openDetail(c.id)}>
                                                Detalle
                                            </button>
                                        </div>
                                    </div>
                                </div>
                            ))}
                        </div>
                    </>
                )}
            </div>

            {/* Paginación simple */}
            <div className="mt-4 flex items-center justify-between">
                <div className="text-xs text-gray-600">
                    Página {page} de {totalPages}
                </div>
                <div className="flex items-center gap-2">
                    <button
                        className="rounded-xl border px-3 py-1 text-sm disabled:opacity-50"
                        onClick={() => setPage((p) => Math.max(1, p - 1))}
                        disabled={page <= 1}
                    >
                        Anterior
                    </button>
                    <button
                        className="rounded-xl border px-3 py-1 text-sm disabled:opacity-50"
                        onClick={() => setPage((p) => Math.min(totalPages, p + 1))}
                        disabled={page >= totalPages}
                    >
                        Siguiente
                    </button>
                </div>
            </div>

            {/* Modal detalle de cuota */}
            {detailId !== null && (
                <div
                    className="fixed inset-0 z-50 grid place-items-center bg-black/40 p-4"
                    role="dialog"
                    aria-modal="true"
                    onKeyDown={(e) => e.key === "Escape" && setDetailId(null)}
                >
                    <div className="w-full max-w-3xl rounded-2xl bg-white p-5 shadow-lg">
                        <div className="flex items-center justify-between">
                            <h3 className="text-lg font-semibold">Detalle de cuota</h3>
                            <button className="rounded-full p-1 text-gray-500 hover:bg-gray-100" onClick={() => setDetailId(null)} aria-label="Cerrar">
                                ✕
                            </button>
                        </div>

                        {detailLoading ? (
                            <div className="mt-4 flex items-center gap-2 text-sm text-gray-500">
                                <Spinner /> Cargando detalle…
                            </div>
                        ) : !detail ? (
                            <div className="mt-4 text-sm text-red-600">No se pudo cargar el detalle.</div>
                        ) : (
                            <>
                                {/* Encabezado */}
                                <div className="mt-3 grid grid-cols-1 gap-2 sm:grid-cols-2">
                                    <div className="text-sm">
                                        <div className="text-gray-500">Unidad</div>
                                        <div className="font-medium">
                                            {detail.unidad_label || `${detail.bloque_nombre || ""} · ${detail.piso_nombre || ""} · ${detail.unidad_numero || ""}`}
                                        </div>
                                    </div>
                                    <div className="text-sm">
                                        <div className="text-gray-500">Periodo / Vencimiento</div>
                                        <div className="font-medium">
                                            {detail.periodo?.slice(0, 7)} · {detail.vencimiento?.slice(0, 10)}
                                        </div>
                                    </div>
                                    <div className="text-sm">
                                        <div className="text-gray-500">Estado</div>
                                        <div className="flex items-center gap-2">
                                            {estadoBadge(detail.estado)}
                                            {detail.en_mora ? <Badge variant="danger">En mora</Badge> : <Badge variant="muted">Al día</Badge>}
                                        </div>
                                    </div>
                                    <div className="text-sm">
                                        <div className="text-gray-500">Montos</div>
                                        <div className="font-medium">
                                            Total: {detail.monto_total} · Pagado: {detail.monto_pagado_acum} · Saldo: {detail.saldo}
                                        </div>
                                    </div>
                                </div>

                                {/* Items */}
                                <div className="mt-4 rounded-2xl border">
                                    <div className="max-h-[50vh] overflow-y-auto overscroll-contain" style={{ scrollbarGutter: "stable" }}>
                                        <table className="w-full text-sm">
                                            <thead className="sticky top-0 z-10 bg-gray-50 text-left text-gray-600 shadow-sm">
                                            <tr>
                                                <th className="px-4 py-2">Tipo</th>
                                                <th className="px-4 py-2">Concepto</th>
                                                <th className="px-4 py-2">Fecha</th>
                                                <th className="px-4 py-2 text-right">Monto</th>
                                            </tr>
                                            </thead>
                                            <tbody>
                                            {detail.items?.length ? (
                                                detail.items.map((it) => (
                                                    <tr key={it.id} className="border-t">
                                                        <td className="px-4 py-2">{tipoItemPill(it.tipo)}</td>
                                                        <td className="px-4 py-2 truncate max-w-[28rem]" title={it.concepto}>
                                                            {it.concepto}
                                                        </td>
                                                        <td className="px-4 py-2">{it.created_at?.slice(0, 10)}</td>
                                                        <td className="px-4 py-2 text-right">{it.monto}</td>
                                                    </tr>
                                                ))
                                            ) : (
                                                <tr>
                                                    <td colSpan={4} className="px-4 py-6 text-center text-gray-500">
                                                        Sin items.
                                                    </td>
                                                </tr>
                                            )}
                                            </tbody>
                                        </table>
                                    </div>
                                </div>

                                <div className="mt-4 flex justify-end gap-2">
                                    <button className="rounded-xl border px-3 py-2 text-sm" onClick={() => setDetailId(null)}>
                                        Cerrar
                                    </button>
                                    <button
                                        className="inline-flex items-center gap-2 rounded-xl border px-3 py-2 text-sm transition hover:bg-black hover:text-white"
                                        onClick={() => openDetail(detail.id)}
                                    >
                                        {detailLoading && <Spinner />} Refrescar
                                    </button>
                                </div>
                            </>
                        )}
                    </div>
                </div>
            )}
        </div>
    );
}
