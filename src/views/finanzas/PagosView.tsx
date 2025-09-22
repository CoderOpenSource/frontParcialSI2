import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { toast } from "sonner";
import {
    listPagos,
    getPago,
    conciliarPago,
    anularPago,
    pagarCuota,                 // 👈 NUEVO
    type Pago,
    type EstadoPago,
    type MetodoPago,
} from "../../services/pagos";
import {
    listCuotas,                // 👈 NUEVO
    type Cuota,                // 👈 NUEVO
} from "../../services/cuotas";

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

/* ================= VISTA: Pagos ================= */
export default function PagosView() {
    // Filtros pagos
    const [q, setQ] = useState("");
    const qDebounced = useDebouncedValue(q, 300);
    const [estado, setEstado] = useState<"" | EstadoPago>("");
    const [metodo, setMetodo] = useState<"" | MetodoPago>("");
    const [fechaFrom, setFechaFrom] = useState<string>("");
    const [fechaTo, setFechaTo] = useState<string>("");
    const [mis, setMis] = useState<boolean>(false);
    const [ordering, setOrdering] =
        useState<"-fecha" | "fecha" | "monto" | "-monto" | "metodo" | "estado">("-fecha");

    // Paginación pagos
    const [page, setPage] = useState(1);
    const [pageSize] = useState(10);
    const [total, setTotal] = useState(0);
    const totalPages = useMemo(() => Math.max(1, Math.ceil(total / pageSize)), [total, pageSize]);

    // Data pagos
    const [items, setItems] = useState<Pago[]>([]);
    const [loading, setLoading] = useState(true);
    const [error, setError] = useState<string | null>(null);

    // Ver detalle pago
    const [detailId, setDetailId] = useState<number | string | null>(null);
    const [detail, setDetail] = useState<Pago | null>(null);
    const [loadingDetail, setLoadingDetail] = useState(false);

    // Anular
    const [anularId, setAnularId] = useState<number | string | null>(null);
    const [motivoAnulacion, setMotivoAnulacion] = useState("");
    const [anulando, setAnulando] = useState(false);

    // Registrar pago (modal)
    const [showRegPago, setShowRegPago] = useState(false);
    // búsqueda cuotas
    const [cSearch, setCSearch] = useState("");
    const cSearchDebounced = useDebouncedValue(cSearch, 300);
    const [cPage, setCPage] = useState(1);
    const [cPageSize] = useState(10);
    const [cTotal, setCTotal] = useState(0);
    const cTotalPages = useMemo(() => Math.max(1, Math.ceil(cTotal / cPageSize)), [cTotal, cPageSize]);
    const [cuotas, setCuotas] = useState<Cuota[]>([]);
    const [loadingCuotas, setLoadingCuotas] = useState(false);
    const [selectedCuota, setSelectedCuota] = useState<Cuota | null>(null);
    // form pago
    const [payMonto, setPayMonto] = useState<string>("");
    const [payMetodo, setPayMetodo] = useState<MetodoPago>("EFECTIVO");
    const [payRef, setPayRef] = useState<string>("");
    const [payEmail, setPayEmail] = useState<string>("");
    const [pagando, setPagando] = useState(false);

    // Secuencia para abortar respuestas viejas
    const reqSeqRef = useRef(0);
    const shortRef = (s?: string, head = 12, tail = 6) => {
        if (!s) return "—";
        if (s.length <= head + tail + 3) return s;
        return `${s.slice(0, head)}…${s.slice(-tail)}`;
    };

    /* ---------- fetch lista pagos ---------- */
    const fetchList = useCallback(async () => {
        const mySeq = ++reqSeqRef.current;
        try {
            setLoading(true);
            const { items, total } = await listPagos({
                q: qDebounced || undefined,
                estado: estado || undefined,
                metodo: metodo || undefined,
                fecha_from: fechaFrom || undefined,
                fecha_to: fechaTo || undefined,
                ordering,
                page,
                pageSize,
                mis: mis || undefined,
            });
            if (mySeq !== reqSeqRef.current) return;
            setItems(items ?? []);
            setTotal(Number(total ?? 0));
            setError(null);
        } catch (e: any) {
            if (mySeq !== reqSeqRef.current) return;
            const msg = e?.message || "Error cargando pagos";
            setError(msg);
            toast.error(msg);
        } finally {
            if (mySeq === reqSeqRef.current) setLoading(false);
        }
    }, [qDebounced, estado, metodo, fechaFrom, fechaTo, ordering, page, pageSize, mis]);

    useEffect(() => {
        fetchList();
    }, [fetchList]);

    /* ---------- fetch cuotas (para pagar) ---------- */
    const fetchCuotas = useCallback(async () => {
        try {
            setLoadingCuotas(true);
            const { items, total } = await listCuotas({
                search: cSearchDebounced || undefined,    // requiere SearchFilter en backend
                estado: "PEND",                           // solo cuotas pendientes
                ordering: "-vencimiento",
                page: cPage,
                pageSize: cPageSize,
            });
            setCuotas(items ?? []);
            setCTotal(Number(total ?? 0));
        } catch (e: any) {
            toast.error(e?.message || "Error cargando cuotas");
        } finally {
            setLoadingCuotas(false);
        }
    }, [cSearchDebounced, cPage, cPageSize]);

    useEffect(() => {
        if (showRegPago) fetchCuotas();
    }, [showRegPago, fetchCuotas]);

    /* ---------- helpers ---------- */
    const estadoLabel = (e?: EstadoPago) =>
        e === "REG" ? "Registrado" : e === "CONC" ? "Conciliado" : e === "RECH" ? "Rechazado" : e === "ANUL" ? "Anulado" : "—";

    const metodoLabel = (m?: MetodoPago) =>
        m === "EFECTIVO" ? "Efectivo" : m === "QR" ? "QR" : m === "TARJETA" ? "Tarjeta" : m === "TRANSFER" ? "Transferencia" : "—";

    const estadoVariant = (e?: EstadoPago): "muted" | "info" | "success" | "warning" | "danger" => {
        switch (e) {
            case "REG":
                return "info";
            case "CONC":
                return "success";
            case "RECH":
                return "warning";
            case "ANUL":
                return "danger";
            default:
                return "muted";
        }
    };

    /* ---------- ver detalle ---------- */
    const openDetail = async (id: number | string) => {
        setDetailId(id);
        setDetail(null);
        setLoadingDetail(true);
        try {
            const p = await getPago(id);
            setDetail(p);
        } catch (e: any) {
            toast.error(e?.message || "No se pudo cargar el detalle");
            setDetailId(null);
        } finally {
            setLoadingDetail(false);
        }
    };

    /* ---------- acciones pago existente ---------- */
    const onConciliar = async (id: number | string) => {
        const p = conciliarPago(id);
        toast.promise(p, {
            loading: "Conciliando…",
            success: "Pago conciliado",
            error: (e) => e?.message || "Error al conciliar",
        });
        await p;
        await fetchList();
        if (detailId === id) openDetail(id);
    };

    const onAnular = async () => {
        if (!anularId) return;
        setAnulando(true);
        try {
            const p = anularPago(anularId, motivoAnulacion.trim());
            toast.promise(p, {
                loading: "Anulando…",
                success: "Pago anulado",
                error: (e) => e?.message || "Error al anular",
            });
            await p;
            setAnularId(null);
            setMotivoAnulacion("");
            await fetchList();
            if (detailId === anularId) openDetail(anularId);
        } finally {
            setAnulando(false);
        }
    };

    /* ---------- registrar pago (pagar cuota) ---------- */
    const canPay = !!selectedCuota && Number(payMonto) > 0;

    const onPagar = async () => {
        if (!selectedCuota) {
            toast.error("Selecciona una cuota");
            return;
        }
        if (!Number(payMonto) || Number(payMonto) <= 0) {
            toast.error("Monto inválido");
            return;
        }
        setPagando(true);
        try {
            const prom = pagarCuota(selectedCuota.id, {
                monto: payMonto,
                metodo: payMetodo,
                referencia: payRef || undefined,
                email_recibo: payEmail || undefined,
            });
            toast.promise(prom, {
                loading: "Registrando pago…",
                success: "Pago registrado",
                error: (e) => e?.message || "Error al registrar el pago",
            });
            const pago = await prom;

            // limpiar y cerrar
            setSelectedCuota(null);
            setPayMonto("");
            setPayMetodo("EFECTIVO");
            setPayRef("");
            setPayEmail("");
            setShowRegPago(false);

            // refrescar listados
            await fetchList();

            // sugerencia: si la cuota quedó en saldo 0, se emite comprobante y puede retornar en el Pago
            if ((pago as any)?.comprobante_pdf_url) {
                toast.success("Se emitió el comprobante. Puedes descargarlo desde el pago.");
            }
        } finally {
            setPagando(false);
        }
    };

    /* ============== Render ============== */
    return (
        <div className="mt-6">
            {/* Toolbar & filtros */}
            <div className="flex flex-col gap-3 sm:flex-row sm:items-end sm:justify-between">
                <div className="grid w-full grid-cols-1 gap-2 sm:w-auto sm:grid-cols-[minmax(16rem,24rem)_auto_auto_auto_auto]">
                    {/* estado */}
                    <select
                        value={estado}
                        onChange={(e) => {
                            setEstado(e.target.value as EstadoPago | "");
                            setPage(1);
                        }}
                        className="rounded-2xl border px-3 py-2 text-sm outline-none focus:ring-2 focus:ring-black/10"
                        title="Estado"
                    >
                        <option value="">Todos los estados</option>
                        <option value="REG">Registrado</option>
                        <option value="CONC">Conciliado</option>
                        <option value="RECH">Rechazado</option>
                        <option value="ANUL">Anulado</option>
                    </select>

                    {/* método */}
                    <select
                        value={metodo}
                        onChange={(e) => {
                            setMetodo(e.target.value as MetodoPago | "");
                            setPage(1);
                        }}
                        className="rounded-2xl border px-3 py-2 text-sm outline-none focus:ring-2 focus:ring-black/10"
                        title="Método"
                    >
                        <option value="">Todos los métodos</option>
                        <option value="EFECTIVO">Efectivo</option>
                        <option value="QR">QR</option>
                        <option value="TARJETA">Tarjeta</option>
                        <option value="TRANSFER">Transferencia</option>
                    </select>

                    {/* fechas */}
                    <input
                        type="date"
                        value={fechaFrom}
                        onChange={(e) => {
                            setFechaFrom(e.target.value);
                            setPage(1);
                        }}
                        className="rounded-2xl border px-3 py-2 text-sm outline-none focus:ring-2 focus:ring-black/10"
                        title="Desde (fecha)"
                    />
                    <input
                        type="date"
                        value={fechaTo}
                        onChange={(e) => {
                            setFechaTo(e.target.value);
                            setPage(1);
                        }}
                        className="rounded-2xl border px-3 py-2 text-sm outline-none focus:ring-2 focus:ring-black/10"
                        title="Hasta (fecha)"
                    />
                </div>

                <div className="flex items-center gap-3">
                    <select
                        value={ordering}
                        onChange={(e) => {
                            setOrdering(e.target.value as any);
                            setPage(1);
                        }}
                        className="rounded-2xl border px-3 py-2 text-sm outline-none focus:ring-2 focus:ring-black/10"
                        title="Ordenar por"
                    >
                        <option value="-fecha">Fecha (recientes)</option>
                        <option value="fecha">Fecha (antiguos)</option>
                        <option value="-monto">Monto (desc)</option>
                        <option value="monto">Monto (asc)</option>
                        <option value="metodo">Método</option>
                        <option value="estado">Estado</option>
                    </select>

                    <Badge>{total} pagos</Badge>

                    {/* 👇 NUEVO: abrir modal registrar pago */}
                    <button
                        className="rounded-2xl border px-3 py-2 text-sm hover:bg-gray-50"
                        onClick={() => setShowRegPago(true)}
                    >
                        Registrar pago
                    </button>
                </div>
            </div>

            {/* Tabla / Cards */}
            <div className="mt-4">
                {loading ? (
                    <div className="flex items-center gap-2 text-sm text-gray-500">
                        <Spinner /> Cargando pagos…
                    </div>
                ) : error ? (
                    <div className="text-sm text-red-600">Error: {error}</div>
                ) : items.length === 0 ? (
                    <div className="rounded-2xl border p-6 text-sm text-gray-600">No hay pagos.</div>
                ) : (
                    <>
                        {/* Desktop table */}
                        <div className="hidden rounded-2xl border md:block">
                            <div className="max-h-[60vh] overflow-y-auto overscroll-contain" style={{ scrollbarGutter: "stable" }}>
                                <table className="w-full table-fixed text-sm">
                                    <colgroup>
                                        <col className="w-40" />   {/* Fecha */}
                                        <col className="w-24" />   {/* Monto */}
                                        <col className="w-28" />   {/* Estado */}
                                        <col className="w-72" />   {/* Referencia */}
                                        <col className="w-40" />   {/* Acciones */}
                                    </colgroup>

                                    <thead className="sticky top-0 z-10 bg-gray-50 text-left text-gray-600 shadow-sm">
                                    <tr className="uppercase tracking-wide">
                                        <th className="px-2 py-1.5">Fecha</th>
                                        <th className="px-2 py-1.5 text-right">Monto</th>
                                        <th className="px-2 py-1.5">Estado</th>
                                        <th className="px-2 py-1.5">Referencia</th>
                                        <th className="px-2 py-1.5 text-right">Acciones</th>
                                    </tr>
                                    </thead>

                                    <tbody>
                                    {items.map((p) => (
                                        <tr key={p.id} className="border-t">
                                            <td className="px-2 py-1.5 whitespace-nowrap text-gray-800">
                                                {new Date(p.fecha).toLocaleString(undefined, {
                                                    day: "2-digit", month: "2-digit", year: "2-digit",
                                                    hour: "2-digit", minute: "2-digit",
                                                })}
                                            </td>

                                            <td className="px-2 py-1.5 whitespace-nowrap text-right font-medium text-gray-900">
                                                {p.monto}
                                            </td>

                                            <td className="px-2 py-1.5 whitespace-nowrap">
                                                <Badge variant={estadoVariant(p.estado)}>{estadoLabel(p.estado)}</Badge>
                                            </td>

                                            <td className="px-2 py-1.5">
                                                <div className="truncate whitespace-nowrap" title={p.referencia || ""}>
                                                    {shortRef(p.referencia, 18, 8)}
                                                </div>
                                            </td>

                                            <td className="px-2 py-1.5">
                                                <div className="flex flex-wrap items-center justify-end gap-2">
                                                    <button className="hover:underline" onClick={() => openDetail(p.id)}>Ver</button>
                                                    {p.estado === "REG" && (
                                                        <button className="text-emerald-700 hover:underline" onClick={() => onConciliar(p.id)}>
                                                            Conciliar
                                                        </button>
                                                    )}
                                                    {p.estado !== "ANUL" && (
                                                        <button className="text-red-600 hover:underline" onClick={() => setAnularId(p.id)}>
                                                            Anular…
                                                        </button>
                                                    )}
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
                            {items.map((p) => (
                                <div key={p.id} className="rounded-2xl border p-3">
                                    <div className="flex items-start justify-between gap-3">
                                        <div className="min-w-0">
                                            <div className="text-sm font-semibold text-gray-900">{new Date(p.fecha).toLocaleString()}</div>
                                            <div className="mt-0.5 text-xs text-gray-600">
                                                {(p as any).unidad_label ||
                                                    `B${(p as any).bloque_nombre ?? p.bloque} · P${(p as any).piso_nombre ?? p.piso} · U${(p as any).unidad_numero ?? p.unidad}`}
                                            </div>
                                            <div className="mt-1 flex flex-wrap items-center gap-2 text-xs">
                                                <Badge variant="muted">Monto: {p.monto}</Badge>
                                                <Badge variant="muted">{metodoLabel(p.metodo)}</Badge>
                                                <Badge variant={estadoVariant(p.estado)}>{estadoLabel(p.estado)}</Badge>
                                            </div>
                                            <div className="mt-1 truncate text-xs text-gray-600">
                                                Ref: {p.referencia || "—"}
                                            </div>
                                            <div className="mt-1 text-xs">
                                                {p.comprobante_pdf_url ? (
                                                    <a href={p.comprobante_pdf_url} target="_blank" rel="noreferrer" className="text-blue-700 hover:underline">
                                                        Ver comprobante
                                                    </a>
                                                ) : p.comprobante_numero ? (
                                                    <span className="text-gray-700">
                            {p.comprobante_serie ? `${p.comprobante_serie}-` : ""}{p.comprobante_numero}
                          </span>
                                                ) : (
                                                    "Sin comprobante"
                                                )}
                                            </div>
                                        </div>
                                        <div className="flex flex-col items-end gap-1 text-xs">
                                            <button className="text-gray-700 hover:underline" onClick={() => openDetail(p.id)}>
                                                Ver
                                            </button>
                                            {p.estado === "REG" && (
                                                <button className="text-emerald-700 hover:underline" onClick={() => onConciliar(p.id)}>
                                                    Conciliar
                                                </button>
                                            )}
                                            {p.estado !== "ANUL" && (
                                                <button className="text-red-600 hover:underline" onClick={() => setAnularId(p.id)}>
                                                    Anular…
                                                </button>
                                            )}
                                        </div>
                                    </div>
                                </div>
                            ))}
                        </div>
                    </>
                )}
            </div>

            {/* Paginación pagos */}
            <div className="mt-4 flex items-center justify-between">
                <div className="text-xs text-gray-600">Página {page} de {totalPages}</div>
                <div className="flex items-center gap-2">
                    <button className="rounded-xl border px-3 py-1 text-sm disabled:opacity-50" onClick={() => setPage((p) => Math.max(1, p - 1))} disabled={page <= 1}>
                        Anterior
                    </button>
                    <button className="rounded-xl border px-3 py-1 text-sm disabled:opacity-50" onClick={() => setPage((p) => Math.min(totalPages, p + 1))} disabled={page >= totalPages}>
                        Siguiente
                    </button>
                </div>
            </div>

            {/* Modal: detalle pago */}
            {detailId !== null && (
                <div
                    className="fixed inset-0 z-50 grid place-items-center bg-black/40 p-4"
                    role="dialog"
                    aria-modal="true"
                    onKeyDown={(e) => e.key === "Escape" && setDetailId(null)}
                >
                    <div className="w-full max-w-xl rounded-2xl bg-white p-5 shadow-lg">
                        <div className="flex items-center justify-between">
                            <h3 className="text-lg font-semibold">Detalle de pago</h3>
                            <button className="rounded-full p-1 text-gray-500 hover:bg-gray-100" onClick={() => setDetailId(null)} aria-label="Cerrar">✕</button>
                        </div>

                        {loadingDetail ? (
                            <div className="mt-4 flex items-center gap-2 text-sm text-gray-500">
                                <Spinner /> Cargando…
                            </div>
                        ) : !detail ? (
                            <div className="mt-4 text-sm text-gray-600">No se pudo cargar el pago.</div>
                        ) : (
                            <>
                                <dl className="mt-3 space-y-2 text-sm">
                                    <div className="grid grid-cols-3 gap-2">
                                        <dt className="text-gray-500">Fecha</dt>
                                        <dd className="col-span-2">{new Date(detail.fecha).toLocaleString()}</dd>
                                    </div>
                                    <div className="grid grid-cols-3 gap-2">
                                        <dt className="text-gray-500">Unidad</dt>
                                        <dd className="col-span-2">
                                            {(detail as any).unidad_label ||
                                                `B${(detail as any).bloque_nombre ?? detail.bloque} · P${(detail as any).piso_nombre ?? detail.piso} · U${(detail as any).unidad_numero ?? detail.unidad}`}
                                        </dd>
                                    </div>
                                    <div className="grid grid-cols-3 gap-2">
                                        <dt className="text-gray-500">Monto</dt>
                                        <dd className="col-span-2">{detail.monto}</dd>
                                    </div>
                                    <div className="grid grid-cols-3 gap-2">
                                        <dt className="text-gray-500">Método</dt>
                                        <dd className="col-span-2">{metodoLabel(detail.metodo)}</dd>
                                    </div>
                                    <div className="grid grid-cols-3 gap-2">
                                        <dt className="text-gray-500">Estado</dt>
                                        <dd className="col-span-2">
                                            <Badge variant={estadoVariant(detail.estado)}>{estadoLabel(detail.estado)}</Badge>
                                        </dd>
                                    </div>
                                    <div className="grid grid-cols-3 gap-2">
                                        <dt className="text-gray-500">Referencia</dt>
                                        <dd className="col-span-2">{detail.referencia || "—"}</dd>
                                    </div>
                                    <div className="grid grid-cols-3 gap-2">
                                        <dt className="text-gray-500">Comprobante</dt>
                                        <dd className="col-span-2">
                                            {detail.comprobante_pdf_url ? (
                                                <a href={detail.comprobante_pdf_url} target="_blank" rel="noreferrer" className="text-blue-700 hover:underline">
                                                    Ver PDF
                                                </a>
                                            ) : detail.comprobante_numero ? (
                                                <span className="text-gray-700">
                          {detail.comprobante_serie ? `${detail.comprobante_serie}-` : ""}{detail.comprobante_numero}
                        </span>
                                            ) : (
                                                "—"
                                            )}
                                        </dd>
                                    </div>

                                    {detail.estado === "ANUL" && (
                                        <>
                                            <div className="grid grid-cols-3 gap-2">
                                                <dt className="text-gray-500">Motivo anulación</dt>
                                                <dd className="col-span-2">{detail.motivo_anulacion || "—"}</dd>
                                            </div>
                                            <div className="grid grid-cols-3 gap-2">
                                                <dt className="text-gray-500">Fecha anulación</dt>
                                                <dd className="col-span-2">{detail.fecha_anulacion ? new Date(detail.fecha_anulacion).toLocaleString() : "—"}</dd>
                                            </div>
                                        </>
                                    )}
                                </dl>

                                <div className="mt-4 flex justify-end gap-2">
                                    <button className="rounded-xl border px-3 py-2 text-sm" onClick={() => setDetailId(null)}>
                                        Cerrar
                                    </button>
                                    {detail.estado === "REG" && (
                                        <button
                                            className="rounded-xl border px-3 py-2 text-sm text-emerald-700 hover:bg-emerald-50"
                                            onClick={() => onConciliar(detail.id)}
                                        >
                                            Conciliar
                                        </button>
                                    )}
                                    {detail.estado !== "ANUL" && (
                                        <button
                                            className="rounded-xl border px-3 py-2 text-sm text-red-600 hover:bg-red-50"
                                            onClick={() => setAnularId(detail.id)}
                                        >
                                            Anular…
                                        </button>
                                    )}
                                </div>
                            </>
                        )}
                    </div>
                </div>
            )}

            {/* Modal: anular */}
            {anularId !== null && (
                <div
                    className="fixed inset-0 z-50 grid place-items-center bg-black/40 p-4"
                    role="dialog"
                    aria-modal="true"
                    onKeyDown={(e) => e.key === "Escape" && setAnularId(null)}
                >
                    <div className="w-full max-w-sm rounded-2xl bg-white p-5 shadow-lg">
                        <div className="flex items-center justify-between">
                            <h3 className="text-lg font-semibold">Anular pago</h3>
                            <button className="rounded-full p-1 text-gray-500 hover:bg-gray-100" onClick={() => setAnularId(null)} aria-label="Cerrar">✕</button>
                        </div>
                        <p className="mt-2 text-sm text-gray-600">
                            ¿Seguro que deseas anular el pago <b>#{anularId}</b>? Esta acción no se puede deshacer.
                        </p>
                        <div className="mt-3">
                            <label className="text-sm text-gray-700">Motivo (opcional)</label>
                            <input
                                value={motivoAnulacion}
                                onChange={(e) => setMotivoAnulacion(e.target.value)}
                                className="mt-1 w-full rounded-xl border px-3 py-2 text-sm outline-none focus:ring-2 focus:ring-black/10"
                                placeholder="Ej: pago duplicado, reverso bancario…"
                            />
                        </div>
                        <div className="mt-4 flex justify-end gap-2">
                            <button className="rounded-xl border px-3 py-2 text-sm" onClick={() => setAnularId(null)}>
                                Cancelar
                            </button>
                            <button
                                className="inline-flex items-center gap-2 rounded-xl border px-3 py-2 text-sm text-red-600 hover:bg-red-50 disabled:opacity-50"
                                onClick={onAnular}
                                disabled={anulando}
                            >
                                {anulando && <Spinner />} Anular
                            </button>
                        </div>
                    </div>
                </div>
            )}

            {/* Modal: Registrar pago de cuota */}
            {showRegPago && (
                <div
                    className="fixed inset-0 z-50 grid place-items-center bg-black/40 p-4"
                    role="dialog"
                    aria-modal="true"
                    onKeyDown={(e) => e.key === "Escape" && setShowRegPago(false)}
                >
                    {/* 🔧 max-h + flex-col + scroll interno */}
                    <div className="w-full max-w-3xl max-h-[90vh] rounded-2xl bg-white shadow-lg flex flex-col">
                        {/* Header (no hace scroll) */}
                        <div className="p-5 flex items-center justify-between flex-none border-b">
                            <h3 className="text-lg font-semibold">Registrar pago de cuota</h3>
                            <button
                                className="rounded-full p-1 text-gray-500 hover:bg-gray-100"
                                onClick={() => setShowRegPago(false)}
                                aria-label="Cerrar"
                            >
                                ✕
                            </button>
                        </div>

                        {/* Body scrollable */}
                        <div
                            className="flex-1 overflow-y-auto p-5"
                            style={{ scrollbarGutter: "stable" }}
                        >
                            {/* Buscador de cuotas */}
                            <div className="grid gap-2 sm:grid-cols-[1fr_auto]">
                                <input
                                    value={cSearch}
                                    onChange={(e) => {
                                        setCSearch(e.target.value);
                                        setCPage(1);
                                    }}
                                    className="rounded-2xl border px-3 py-2 text-sm outline-none focus:ring-2 focus:ring-black/10"
                                    placeholder="Buscar unidad / bloque / piso…"
                                />
                                <button
                                    className="rounded-2xl border px-3 py-2 text-sm hover:bg-gray-50"
                                    onClick={fetchCuotas}
                                >
                                    Buscar
                                </button>
                            </div>

                            {/* Lista de cuotas pendientes */}
                            <div className="mt-3 rounded-2xl border">
                                <div
                                    className="max-h-[40vh] overflow-y-auto overscroll-contain"
                                    style={{ scrollbarGutter: "stable" }}
                                >
                                    {loadingCuotas ? (
                                        <div className="flex items-center gap-2 p-3 text-sm text-gray-500">
                                            <Spinner /> Cargando cuotas…
                                        </div>
                                    ) : cuotas.length === 0 ? (
                                        <div className="p-3 text-sm text-gray-600">No hay cuotas pendientes.</div>
                                    ) : (
                                        <table className="w-full table-fixed text-sm">
                                            <colgroup>
                                                <col className="w-44" />
                                                <col className="w-[40%]" />
                                                <col className="w-20" />
                                                <col className="w-20" />
                                                <col className="w-28" />
                                            </colgroup>
                                            <thead className="sticky top-0 z-10 bg-gray-50 text-left text-gray-600 shadow-sm">
                                            <tr className="uppercase tracking-wide">
                                                <th className="px-2 py-1.5">Periodo</th>
                                                <th className="px-2 py-1.5">Unidad</th>
                                                <th className="px-2 py-1.5 text-right">Total</th>
                                                <th className="px-2 py-1.5 text-right">Saldo</th>
                                                <th className="px-2 py-1.5"></th>
                                            </tr>
                                            </thead>
                                            <tbody>
                                            {cuotas.map((c) => (
                                                <tr key={c.id} className="border-t">
                                                    <td className="px-2 py-1.5 whitespace-nowrap">
                                                        {new Date(c.periodo).toLocaleDateString(undefined, { year: "numeric", month: "long" })}
                                                    </td>
                                                    <td className="px-2 py-1.5">
                                                        {c.unidad_label ||
                                                            `B${c.bloque_nombre ?? c.bloque} · P${c.piso_nombre ?? c.piso} · U${c.unidad_numero ?? c.unidad}`}
                                                        {c.en_mora && <span className="ml-2 text-xs text-red-600">(en mora)</span>}
                                                    </td>
                                                    <td className="px-2 py-1.5 whitespace-nowrap text-right">{c.monto_total}</td>
                                                    <td className="px-2 py-1.5 whitespace-nowrap text-right font-medium">{c.saldo}</td>
                                                    <td className="px-2 py-1.5 text-right">
                                                        <button
                                                            className={`rounded-xl border px-2 py-1 text-xs ${selectedCuota?.id === c.id ? "bg-gray-100" : "hover:bg-gray-50"}`}
                                                            onClick={() => setSelectedCuota(c)}
                                                        >
                                                            {selectedCuota?.id === c.id ? "Seleccionada" : "Elegir"}
                                                        </button>
                                                    </td>
                                                </tr>
                                            ))}
                                            </tbody>
                                        </table>
                                    )}
                                </div>

                                {/* paginación cuotas */}
                                <div className="flex items-center justify-between p-2">
                                    <div className="text-xs text-gray-600">Página {cPage} de {cTotalPages}</div>
                                    <div className="flex items-center gap-2">
                                        <button className="rounded-xl border px-3 py-1 text-sm disabled:opacity-50" onClick={() => setCPage((p) => Math.max(1, p - 1))} disabled={cPage <= 1}>
                                            Anterior
                                        </button>
                                        <button className="rounded-xl border px-3 py-1 text-sm disabled:opacity-50" onClick={() => setCPage((p) => Math.min(cTotalPages, p + 1))} disabled={cPage >= cTotalPages}>
                                            Siguiente
                                        </button>
                                    </div>
                                </div>
                            </div>

                            {/* Form de pago */}
                            <div className="mt-4 grid gap-3 sm:grid-cols-2">
                                <div className="rounded-2xl border p-3">
                                    <div className="text-sm font-medium text-gray-900">Cuota seleccionada</div>
                                    {selectedCuota ? (
                                        <div className="mt-2 text-sm text-gray-700">
                                            <div><b>Periodo:</b> {new Date(selectedCuota.periodo).toLocaleDateString(undefined, { year: "numeric", month: "long" })}</div>
                                            <div><b>Unidad:</b> {selectedCuota.unidad_label || `B${selectedCuota.bloque_nombre ?? selectedCuota.bloque} · P${selectedCuota.piso_nombre ?? selectedCuota.piso} · U${selectedCuota.unidad_numero ?? selectedCuota.unidad}`}</div>
                                            <div className="mt-1"><b>Total:</b> {selectedCuota.monto_total} &nbsp;·&nbsp; <b>Saldo:</b> {selectedCuota.saldo}</div>
                                            {selectedCuota.en_mora && <div className="mt-1 text-red-600">En mora</div>}
                                        </div>
                                    ) : (
                                        <div className="mt-2 text-sm text-gray-600">Elige una cuota de la lista.</div>
                                    )}
                                </div>

                                <div className="rounded-2xl border p-3">
                                    <div className="text-sm font-medium text-gray-900">Datos del pago</div>
                                    <div className="mt-2 grid grid-cols-1 gap-2">
                                        <label className="text-xs text-gray-600">Monto</label>
                                        <input
                                            type="number"
                                            min="0"
                                            step="0.01"
                                            value={payMonto}
                                            onChange={(e) => setPayMonto(e.target.value)}
                                            className="rounded-xl border px-3 py-2 text-sm outline-none focus:ring-2 focus:ring-black/10"
                                            placeholder="0.00"
                                        />

                                        <label className="mt-2 text-xs text-gray-600">Método</label>
                                        <select
                                            value={payMetodo}
                                            onChange={(e) => setPayMetodo(e.target.value as MetodoPago)}
                                            className="rounded-xl border px-3 py-2 text-sm outline-none focus:ring-2 focus:ring-black/10"
                                        >
                                            <option value="EFECTIVO">Efectivo</option>
                                            <option value="QR">QR</option>
                                            <option value="TARJETA">Tarjeta</option>
                                            <option value="TRANSFER">Transferencia</option>
                                        </select>

                                        <label className="mt-2 text-xs text-gray-600">Referencia (opcional)</label>
                                        <input
                                            value={payRef}
                                            onChange={(e) => setPayRef(e.target.value)}
                                            className="rounded-xl border px-3 py-2 text-sm outline-none focus:ring-2 focus:ring-black/10"
                                            placeholder="# op/txn, últimos 4, etc."
                                        />

                                        <label className="mt-2 text-xs text-gray-600">Email para recibo (opcional)</label>
                                        <input
                                            type="email"
                                            value={payEmail}
                                            onChange={(e) => setPayEmail(e.target.value)}
                                            className="rounded-xl border px-3 py-2 text-sm outline-none focus:ring-2 focus:ring-black/10"
                                            placeholder="cliente@correo.com"
                                        />
                                    </div>
                                </div>
                            </div>
                        </div>

                        {/* Footer (no hace scroll) */}
                        <div className="p-5 flex justify-end gap-2 flex-none border-t">
                            <button className="rounded-xl border px-3 py-2 text-sm" onClick={() => setShowRegPago(false)}>
                                Cerrar
                            </button>
                            <button
                                className="inline-flex items-center gap-2 rounded-xl border px-3 py-2 text-sm text-emerald-700 hover:bg-emerald-50 disabled:opacity-50"
                                onClick={onPagar}
                                disabled={!canPay || pagando}
                            >
                                {pagando && <Spinner />} Pagar cuota
                            </button>
                        </div>
                    </div>
                </div>
            )}

        </div>
    );
}
