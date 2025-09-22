import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { toast } from "sonner";
import {
    listTiposMulta,
    createTipoMulta,
    updateTipoMulta,
    deleteTipoMulta,
    aplicarMultaACuota,
    type TipoMulta,
} from "../../services/multas";
import { listCuotas, type Cuota } from "../../services/cuotas";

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

/* ================= Form types ================= */
type FormMulta = {
    id?: number;
    nombre: string;
    descripcion?: string;
    monto_fijo: string | number;
    porcentaje_sobre_expensa: string | number;
    activo: boolean;
};

const emptyForm: FormMulta = {
    nombre: "",
    descripcion: "",
    monto_fijo: 0,
    porcentaje_sobre_expensa: 0,
    activo: true,
};

/* ============== Vista ============== */
export default function MultasView() {
    // filtros / paginación catálogo de multas
    const [q, setQ] = useState("");
    const [ordering, setOrdering] = useState<
        | "nombre"
        | "-nombre"
        | "monto_fijo"
        | "-monto_fijo"
        | "porcentaje_sobre_expensa"
        | "-porcentaje_sobre_expensa"
        | "activo"
        | "-activo"
    >("nombre");
    const [activoOnly, setActivoOnly] = useState<"" | "true" | "false">("");

    const [page, setPage] = useState(1);
    const [pageSize] = useState(10);
    const [total, setTotal] = useState(0);

    const qDebounced = useDebouncedValue(q, 300);

    // datos
    const [items, setItems] = useState<TipoMulta[]>([]);
    const [loading, setLoading] = useState(true);
    const [error, setError] = useState<string | null>(null);

    // crear/editar
    const [showForm, setShowForm] = useState(false);
    const [saving, setSaving] = useState(false);
    const [editing, setEditing] = useState<FormMulta | null>(null);

    // eliminar
    const [confirmId, setConfirmId] = useState<number | null>(null);
    const [deleting, setDeleting] = useState(false);

    const reqSeqRef = useRef(0);
    const totalPages = useMemo(() => Math.max(1, Math.ceil(total / pageSize)), [total, pageSize]);

    /* ---------- fetch lista multas ---------- */
    const fetchList = useCallback(async () => {
        const mySeq = ++reqSeqRef.current;
        try {
            setLoading(true);
            const { items, total } = await listTiposMulta({
                search: qDebounced || undefined,
                ordering,
                page,
                pageSize,
                activo: activoOnly || undefined,
            });
            if (mySeq !== reqSeqRef.current) return;
            setItems(items ?? []);
            setTotal(Number(total ?? 0));
            setError(null);
        } catch (e: any) {
            if (mySeq !== reqSeqRef.current) return;
            const msg = e?.message || "Error cargando multas";
            setError(msg);
            toast.error(msg);
        } finally {
            if (mySeq === reqSeqRef.current) setLoading(false);
        }
    }, [qDebounced, ordering, page, pageSize, activoOnly]);

    useEffect(() => {
        fetchList();
    }, [fetchList]);

    /* ---------- form helpers ---------- */
    const resetForm = () => {
        setShowForm(false);
        setEditing(null);
    };

    const openCreate = () => {
        resetForm();
        setEditing({ ...emptyForm });
        setShowForm(true);
    };

    const openEdit = (t: TipoMulta) => {
        resetForm();
        setEditing({
            id: t.id,
            nombre: t.nombre,
            descripcion: t.descripcion ?? "",
            monto_fijo: t.monto_fijo,
            porcentaje_sobre_expensa: t.porcentaje_sobre_expensa,
            activo: Boolean(t.activo),
        });
        setShowForm(true);
    };

    const onSubmit = async (e: React.FormEvent) => {
        e.preventDefault();
        if (!editing) return;

        if (!String(editing.nombre).trim()) {
            toast.error("El nombre es obligatorio.");
            return;
        }
        const body = {
            nombre: String(editing.nombre).trim(),
            descripcion: (editing.descripcion ?? "").toString(),
            monto_fijo: editing.monto_fijo,
            porcentaje_sobre_expensa: editing.porcentaje_sobre_expensa,
            activo: Boolean(editing.activo),
        };

        setSaving(true);
        try {
            if (editing.id) {
                const p = updateTipoMulta(editing.id, body, { partial: true });
                toast.promise(p, { loading: "Actualizando…", success: "Multa actualizada", error: (e) => e?.message || "Error al actualizar" });
                await p;
            } else {
                const p = createTipoMulta(body);
                toast.promise(p, { loading: "Creando…", success: "Multa creada", error: (e) => e?.message || "Error al crear" });
                await p;
                setPage(1);
            }
            resetForm();
            await fetchList();
        } finally {
            setSaving(false);
        }
    };

    /* ---------- acciones rápidas ---------- */
    const onToggleActivo = async (t: TipoMulta) => {
        const p = updateTipoMulta(t.id, { activo: !t.activo }, { partial: true });
        toast.promise(p, { loading: "Cambiando estado…", success: "Estado actualizado", error: (e) => e?.message || "Error" });
        await p;
        await fetchList();
    };

    // ======= Picker de cuotas (modal) =======
    type PickerState = null | { multa: TipoMulta };
    const [pickerOpen, setPickerOpen] = useState<PickerState>(null);

    // 🔎 búsqueda local
    const [pickQ, setPickQ] = useState("");
    const pickQDebounced = useDebouncedValue(pickQ, 300);

    // ✍️ concepto
    const [pickConcepto, setPickConcepto] = useState("");

    // 📦 dataset completo (todas las cuotas)
    const [pickAll, setPickAll] = useState<Cuota[]>([]);
    const [pickLoading, setPickLoading] = useState(false);

    // 📄 paginación local sobre filtrados
    const [pickPage, setPickPage] = useState(1);
    const [pickPageSize] = useState(8);

    // Util: normalizador para búsqueda “sin tildes”
    const norm = (s: any) =>
        String(s ?? "")
            .toLowerCase()
            .normalize("NFD")
            .replace(/[\u0300-\u036f]/g, "");

    // Construye el “texto indexable” de cada cuota
    const buildSearchHaystack = (c: Cuota) => {
        const anyc = c as any; // por si el tipo no declara todos los campos
        const parts = [
            c.unidad_label,
            c.periodo,
            c.vencimiento,
            c.saldo,
            c.id,
            anyc.bloque_nombre,
            anyc.piso_nombre,
            anyc.unidad_numero,
            anyc.propietario_nombre,
            anyc.propietario_email,
            anyc.residente_nombre,
            anyc.residente_email,
            anyc.usuario_nombre,
            anyc.usuario_email,
            anyc.concepto,
        ];
        return norm(parts.filter(Boolean).join(" | "));
    };

    // Filtrado local
    const pickFiltered = useMemo(() => {
        const q = norm(pickQDebounced);
        if (!q) return pickAll;
        return pickAll.filter((c) => buildSearchHaystack(c).includes(q));
    }, [pickAll, pickQDebounced]);

    // Paginación local
    const pickTotalPages = useMemo(
        () => Math.max(1, Math.ceil(pickFiltered.length / pickPageSize)),
        [pickFiltered.length, pickPageSize]
    );

    const pickPageSlice = useMemo(() => {
        const start = (pickPage - 1) * pickPageSize;
        return pickFiltered.slice(start, start + pickPageSize);
    }, [pickFiltered, pickPage, pickPageSize]);

    // Cargar TODAS las cuotas (sin estado) del backend — iterando páginas
    const loadAllCuotas = useCallback(async () => {
        setPickLoading(true);
        try {
            const pageSize = 200; // sube/baja según tu API/volumen
            let page = 1;
            let acc: Cuota[] = [];
            // Trae sin filtros de estado y sin search (TODO: ajusta si tu API exige algo)
            for (;;) {
                const { items, total } = await listCuotas({
                    page,
                    pageSize,
                    // ordering opcional; dejamos por vencimiento asc para consistencia
                    ordering: "vencimiento",
                    // 👇 IMPORTANTE: no filtrar por estado; queremos TODAS
                    // estado: undefined,
                    // search: undefined,
                } as any);
                acc = acc.concat(items || []);
                if (!items?.length || acc.length >= (total ?? 0)) break;
                page += 1;
            }
            setPickAll(acc);
            // reset de pag cuando se recarga dataset completo
            setPickPage(1);
        } catch (e: any) {
            toast.error(e?.message || "No se pudieron cargar todas las cuotas");
        } finally {
            setPickLoading(false);
        }
    }, []);

    useEffect(() => {
        if (pickerOpen) {
            // al abrir el picker, trae todo
            loadAllCuotas();
        } else {
            // al cerrar, limpia dataset del picker
            setPickAll([]);
            setPickQ("");
            setPickConcepto("");
            setPickPage(1);
        }
    }, [pickerOpen, loadAllCuotas]);

    const openPickerFor = (multa: TipoMulta) => {
        setPickerOpen({ multa });
    };

    const applyMultaToCuota = async (cuota: Cuota) => {
        if (!pickerOpen) return;
        const concepto = (pickConcepto || `Multa: ${pickerOpen.multa.nombre}`).trim();
        const p = aplicarMultaACuota(cuota.id, { tipo_multa: pickerOpen.multa.id, concepto });
        toast.promise(p, { loading: "Aplicando multa…", success: "Multa aplicada a la cuota", error: (e) => e?.message || "Error al aplicar" });
        await p;
        setPickerOpen(null);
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
                            placeholder="Buscar por nombre o descripción…"
                            className="w-full rounded-2xl border px-10 py-2 text-sm outline-none focus:ring-2 focus:ring-black/10"
                        />
                    </div>

                    {/* activo */}
                    <select
                        value={activoOnly}
                        onChange={(e) => {
                            setActivoOnly(e.target.value as "" | "true" | "false");
                            setPage(1);
                        }}
                        className="w-full rounded-2xl border px-3 py-2 text-sm outline-none focus:ring-2 focus:ring-black/10"
                        title="Activo"
                    >
                        <option value="">Todas</option>
                        <option value="true">Solo activas</option>
                        <option value="false">Solo inactivas</option>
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
                        <option value="nombre">Nombre (A–Z)</option>
                        <option value="-nombre">Nombre (Z–A)</option>
                        <option value="monto_fijo">Monto fijo (asc)</option>
                        <option value="-monto_fijo">Monto fijo (desc)</option>
                        <option value="porcentaje_sobre_expensa">% Expensa (asc)</option>
                        <option value="-porcentaje_sobre_expensa">% Expensa (desc)</option>
                        <option value="-activo">Activas primero</option>
                        <option value="activo">Inactivas primero</option>
                    </select>
                </div>

                <div className="flex items-center gap-2">
                    <Badge>{total} multas</Badge>
                    <button
                        onClick={openCreate}
                        className="inline-flex items-center gap-2 rounded-2xl border px-3 py-2 text-sm font-medium transition hover:bg-black hover:text-white"
                    >
                        <svg className="h-4 w-4" viewBox="0 0 24 24" fill="none" stroke="currentColor">
                            <path d="M12 5v14M5 12h14" strokeWidth="1.5" />
                        </svg>
                        Nueva multa
                    </button>
                </div>
            </div>

            {/* Tabla / Cards */}
            <div className="mt-4">
                {loading ? (
                    <div className="flex items-center gap-2 text-sm text-gray-500">
                        <Spinner /> Cargando multas…
                    </div>
                ) : error ? (
                    <div className="text-sm text-red-600">Error: {error}</div>
                ) : items.length === 0 ? (
                    <div className="rounded-2xl border p-6 text-sm text-gray-600">No hay multas.</div>
                ) : (
                    <>
                        {/* Desktop table */}
                        <div className="hidden rounded-2xl border md:block">
                            <div className="max-h-[60vh] overflow-y-auto overscroll-contain" style={{ scrollbarGutter: "stable" }}>
                                <table className="w-full text-sm">
                                    <thead className="sticky top-0 z-10 bg-gray-50 text-left text-gray-600 shadow-sm">
                                    <tr>
                                        <th className="px-4 py-2">Nombre</th>
                                        <th className="px-4 py-2">Descripción</th>
                                        <th className="px-4 py-2 text-right">Monto fijo</th>
                                        <th className="px-4 py-2 text-right">% sobre expensa</th>
                                        <th className="px-4 py-2">Estado</th>
                                        <th className="w-80 px-4 py-2 text-right">Acciones</th>
                                    </tr>
                                    </thead>
                                    <tbody>
                                    {items.map((t) => (
                                        <tr key={t.id} className="border-t">
                                            <td className="px-4 py-2 font-medium text-gray-900 truncate max-w-[18rem]" title={t.nombre}>
                                                {t.nombre}
                                            </td>
                                            <td className="px-4 py-2 text-gray-700 truncate max-w-[26rem]" title={t.descripcion || ""}>
                                                {t.descripcion || "—"}
                                            </td>
                                            <td className="px-4 py-2 text-right">{t.monto_fijo}</td>
                                            <td className="px-4 py-2 text-right">{t.porcentaje_sobre_expensa}</td>
                                            <td className="px-4 py-2">
                                                <Badge variant={t.activo ? "success" : "muted"}>{t.activo ? "Activa" : "Inactiva"}</Badge>
                                            </td>
                                            <td className="px-4 py-2">
                                                <div className="flex flex-wrap items-center justify-end gap-3">
                                                    <button className="text-emerald-700 hover:underline" onClick={() => onToggleActivo(t)}>
                                                        {t.activo ? "Desactivar" : "Activar"}
                                                    </button>
                                                    <button
                                                        className="text-blue-700 hover:underline"
                                                        onClick={() => openPickerFor(t)}
                                                        title="Buscar y elegir la cuota (local)"
                                                    >
                                                        Aplicar a cuota…
                                                    </button>
                                                    <button className="text-gray-700 hover:underline" onClick={() => openEdit(t)}>
                                                        Editar
                                                    </button>
                                                    <button className="text-red-600 hover:underline" onClick={() => setConfirmId(t.id)}>
                                                        Eliminar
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
                            {items.map((t) => (
                                <div key={t.id} className="rounded-2xl border p-3">
                                    <div className="flex items-start justify-between gap-3">
                                        <div className="min-w-0">
                                            <div className="truncate text-sm font-semibold text-gray-900">{t.nombre}</div>
                                            <div className="mt-1 text-xs text-gray-600 truncate">{t.descripcion || "—"}</div>
                                            <div className="mt-1 flex flex-wrap items-center gap-2 text-xs">
                                                <Badge variant="muted">Fijo: {t.monto_fijo}</Badge>
                                                <Badge variant="muted">%: {t.porcentaje_sobre_expensa}</Badge>
                                                <Badge variant={t.activo ? "success" : "muted"}>{t.activo ? "Activa" : "Inactiva"}</Badge>
                                            </div>
                                        </div>
                                        <div className="flex flex-col items-end gap-1 text-xs">
                                            <button className="text-emerald-700 hover:underline" onClick={() => onToggleActivo(t)}>
                                                {t.activo ? "Desactivar" : "Activar"}
                                            </button>
                                            <button className="text-blue-700 hover:underline" onClick={() => openPickerFor(t)}>
                                                Aplicar…
                                            </button>
                                            <button className="text-gray-700 hover:underline" onClick={() => openEdit(t)}>
                                                Editar
                                            </button>
                                            <button className="text-red-600 hover:underline" onClick={() => setConfirmId(t.id)}>
                                                Eliminar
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

            {/* Modal Crear/Editar */}
            {showForm && editing && (
                <div
                    className="fixed inset-0 z-50 grid place-items-center bg-black/40 p-4"
                    role="dialog"
                    aria-modal="true"
                    onKeyDown={(e) => e.key === "Escape" && resetForm()}
                >
                    <div className="w-full max-w-xl rounded-2xl bg-white p-5 shadow-lg">
                        <div className="flex items-center justify-between">
                            <h3 className="text-lg font-semibold">{editing.id ? "Editar multa" : "Nueva multa"}</h3>
                            <button className="rounded-full p-1 text-gray-500 hover:bg-gray-100" onClick={resetForm} aria-label="Cerrar">
                                ✕
                            </button>
                        </div>

                        <form className="mt-3 space-y-3" onSubmit={onSubmit}>
                            <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
                                <div className="sm:col-span-2">
                                    <label className="text-sm text-gray-700">Nombre</label>
                                    <input
                                        className="mt-1 w-full rounded-xl border px-3 py-2 text-sm outline-none focus:ring-2 focus:ring-black/10"
                                        value={editing.nombre}
                                        onChange={(e) => setEditing((s) => ({ ...(s as FormMulta), nombre: e.target.value }))}
                                        required
                                    />
                                </div>
                                <div>
                                    <label className="text-sm text-gray-700">Monto fijo (Bs)</label>
                                    <input
                                        type="number"
                                        step="0.01"
                                        min="0"
                                        className="mt-1 w-full rounded-xl border px-3 py-2 text-sm outline-none focus:ring-2 focus:ring-black/10"
                                        value={editing.monto_fijo}
                                        onChange={(e) => setEditing((s) => ({ ...(s as FormMulta), monto_fijo: e.target.value }))}
                                    />
                                </div>
                                <div>
                                    <label className="text-sm text-gray-700">% sobre expensa</label>
                                    <input
                                        type="number"
                                        step="0.01"
                                        min="0"
                                        className="mt-1 w-full rounded-xl border px-3 py-2 text-sm outline-none focus:ring-2 focus:ring-black/10"
                                        value={editing.porcentaje_sobre_expensa}
                                        onChange={(e) => setEditing((s) => ({ ...(s as FormMulta), porcentaje_sobre_expensa: e.target.value }))}
                                    />
                                </div>
                            </div>

                            <div>
                                <label className="text-sm text-gray-700">Descripción</label>
                                <textarea
                                    rows={3}
                                    className="mt-1 w-full rounded-xl border px-3 py-2 text-sm outline-none focus:ring-2 focus:ring-black/10"
                                    value={editing.descripcion ?? ""}
                                    onChange={(e) => setEditing((s) => ({ ...(s as FormMulta), descripcion: e.target.value }))}
                                />
                            </div>

                            <div className="flex items-center justify-between">
                                <label className="inline-flex items-center gap-2 text-sm text-gray-700">
                                    <input
                                        type="checkbox"
                                        checked={editing.activo}
                                        onChange={(e) => setEditing((s) => ({ ...(s as FormMulta), activo: e.target.checked }))}
                                    />
                                    Activa
                                </label>
                                <div className="flex gap-2">
                                    <button type="button" className="rounded-xl border px-3 py-2 text-sm" onClick={resetForm}>
                                        Cancelar
                                    </button>
                                    <button
                                        disabled={saving}
                                        className="inline-flex items-center gap-2 rounded-xl border px-3 py-2 text-sm transition hover:bg-black hover:text-white disabled:opacity-50"
                                    >
                                        {saving && <Spinner />} Guardar
                                    </button>
                                </div>
                            </div>
                        </form>
                    </div>
                </div>
            )}

            {/* Confirmación eliminar */}
            {confirmId !== null && (
                <div
                    className="fixed inset-0 z-50 grid place-items-center bg-black/40 p-4"
                    role="dialog"
                    aria-modal="true"
                    onKeyDown={(e) => e.key === "Escape" && setConfirmId(null)}
                >
                    <div className="w-full max-w-sm rounded-2xl bg-white p-5 shadow-lg">
                        <div className="flex items-center justify-between">
                            <h3 className="text-lg font-semibold">Eliminar multa</h3>
                            <button className="rounded-full p-1 text-gray-500 hover:bg-gray-100" onClick={() => setConfirmId(null)} aria-label="Cerrar">
                                ✕
                            </button>
                        </div>
                        <p className="mt-2 text-sm text-gray-600">
                            ¿Seguro que deseas eliminar <b>{items.find((i) => i.id === confirmId)?.nombre}</b>? Esta acción no se puede deshacer.
                        </p>
                        <div className="mt-4 flex justify-end gap-2">
                            <button className="rounded-xl border px-3 py-2 text-sm" onClick={() => setConfirmId(null)}>
                                Cancelar
                            </button>
                            <button
                                className="inline-flex items-center gap-2 rounded-xl border px-3 py-2 text-sm text-red-600 hover:bg-red-50 disabled:opacity-50"
                                onClick={async () => {
                                    // tu onDelete original (no incluido arriba, si lo usas, mantenlo igual)
                                    setDeleting(true);
                                    try {
                                        await deleteTipoMulta(confirmId!);
                                        toast.success("Multa eliminada");
                                        setConfirmId(null);
                                        await fetchList();
                                    } catch (e: any) {
                                        toast.error(e?.message || "Error al eliminar");
                                    } finally {
                                        setDeleting(false);
                                    }
                                }}
                                disabled={deleting}
                            >
                                {deleting && <Spinner />} Eliminar
                            </button>
                        </div>
                    </div>
                </div>
            )}

            {/* Modal: seleccionar cuota para aplicar multa */}
            {pickerOpen && (
                <div
                    className="fixed inset-0 z-50 grid place-items-center bg-black/40 p-4"
                    role="dialog"
                    aria-modal="true"
                    onKeyDown={(e) => e.key === "Escape" && setPickerOpen(null)}
                >
                    <div className="w-full max-w-3xl rounded-2xl bg-white p-5 shadow-lg">
                        <div className="flex items-center justify-between">
                            <h3 className="text-lg font-semibold">Aplicar multa: {pickerOpen.multa.nombre}</h3>
                            <button className="rounded-full p-1 text-gray-500 hover:bg-gray-100" onClick={() => setPickerOpen(null)} aria-label="Cerrar">
                                ✕
                            </button>
                        </div>

                        <div className="mt-3 grid grid-cols-1 gap-3 sm:grid-cols-[1fr_auto]">
                            <input
                                value={pickQ}
                                onChange={(e) => {
                                    setPickQ(e.target.value);
                                    setPickPage(1);
                                }}
                                placeholder="Buscar por unidad, bloque, piso, número, periodo, vencimiento, nombre/email…"
                                className="w-full rounded-xl border px-3 py-2 text-sm outline-none focus:ring-2 focus:ring-black/10"
                            />
                            <button
                                onClick={() => setPickPage(1)} // búsqueda local; solo resetea a la primera página
                                className="rounded-xl border px-3 py-2 text-sm"
                                disabled={pickLoading}
                                title="Búsqueda local"
                            >
                                {pickLoading ? <Spinner /> : "Buscar"}
                            </button>
                        </div>

                        <div className="mt-2">
                            <label className="text-sm text-gray-700">Concepto (opcional)</label>
                            <input
                                value={pickConcepto}
                                onChange={(e) => setPickConcepto(e.target.value)}
                                placeholder={`Ej: Multa: ${pickerOpen.multa.nombre}`}
                                className="mt-1 w-full rounded-xl border px-3 py-2 text-sm outline-none focus:ring-2 focus:ring-black/10"
                            />
                        </div>

                        {/* Resultados */}
                        <div className="mt-4 rounded-2xl border">
                            <div className="max-h-[50vh] overflow-y-auto overscroll-contain" style={{ scrollbarGutter: "stable" }}>
                                <table className="w-full text-sm">
                                    <thead className="sticky top-0 z-10 bg-gray-50 text-left text-gray-600 shadow-sm">
                                    <tr>
                                        <th className="px-4 py-2">Unidad</th>
                                        <th className="px-4 py-2">Periodo</th>
                                        <th className="px-4 py-2">Vencimiento</th>
                                        <th className="px-4 py-2 text-right">Saldo</th>
                                        <th className="w-48 px-4 py-2 text-right">Acciones</th>
                                    </tr>
                                    </thead>
                                    <tbody>
                                    {pickLoading ? (
                                        <tr>
                                            <td colSpan={5} className="px-4 py-6 text-center text-gray-500">
                                                Cargando todas las cuotas…
                                            </td>
                                        </tr>
                                    ) : pickPageSlice.length === 0 ? (
                                        <tr>
                                            <td colSpan={5} className="px-4 py-6 text-center text-gray-500">
                                                Sin resultados
                                            </td>
                                        </tr>
                                    ) : (
                                        pickPageSlice.map((c) => (
                                            <tr key={c.id} className="border-t">
                                                <td className="px-4 py-2">
                                                    {c.unidad_label ||
                                                        `${(c as any).bloque_nombre || ""} · ${(c as any).piso_nombre || ""} · ${(c as any).unidad_numero || ""}`}
                                                </td>
                                                <td className="px-4 py-2">{c.periodo?.slice(0, 7)}</td>
                                                <td className="px-4 py-2">{c.vencimiento?.slice(0, 10)}</td>
                                                <td className="px-4 py-2 text-right">{c.saldo}</td>
                                                <td className="px-4 py-2">
                                                    <div className="flex justify-end">
                                                        <button
                                                            className="rounded-xl border px-3 py-1 text-sm hover:bg-black hover:text-white"
                                                            onClick={() => applyMultaToCuota(c)}
                                                        >
                                                            Elegir
                                                        </button>
                                                    </div>
                                                </td>
                                            </tr>
                                        ))
                                    )}
                                    </tbody>
                                </table>
                            </div>
                        </div>

                        {/* Paginación local */}
                        <div className="mt-3 flex items-center justify-between">
                            <div className="text-xs text-gray-600">
                                Página {pickPage} de {pickTotalPages} — {pickFiltered.length} resultados
                            </div>
                            <div className="flex items-center gap-2">
                                <button
                                    className="rounded-xl border px-3 py-1 text-sm disabled:opacity-50"
                                    onClick={() => setPickPage((p) => Math.max(1, p - 1))}
                                    disabled={pickPage <= 1}
                                >
                                    Anterior
                                </button>
                                <button
                                    className="rounded-xl border px-3 py-1 text-sm disabled:opacity-50"
                                    onClick={() => setPickPage((p) => Math.min(pickTotalPages, p + 1))}
                                    disabled={pickPage >= pickTotalPages}
                                >
                                    Siguiente
                                </button>
                            </div>
                        </div>
                    </div>
                </div>
            )}
        </div>
    );
}
