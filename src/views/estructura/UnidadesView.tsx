// src/views/estructura/UnidadesView.tsx
import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { toast } from "sonner";
import {
    listUnidades,
    createUnidad,
    updateUnidad,
    deleteUnidad,
    type Unidad,
    type UnidadEstado,
    listBloquesLite,
    listPisosByBloqueLite,
} from "../../services/estructura.ts";

/* =============== Helpers =============== */

function useDebouncedValue<T>(value: T, delay = 350) {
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

const Badge = ({ children, variant = "muted" }: { children: React.ReactNode; variant?: "muted" | "success" | "warning" | "danger" }) => {
    const cls =
        variant === "success"
            ? "bg-green-100 text-green-700"
            : variant === "warning"
                ? "bg-amber-100 text-amber-700"
                : variant === "danger"
                    ? "bg-red-100 text-red-700"
                    : "bg-gray-100 text-gray-700";
    return <span className={`inline-flex items-center rounded-full px-2 py-0.5 text-xs ${cls}`}>{children}</span>;
};

const ESTADO_LABEL: Record<UnidadEstado, string> = {
    DISP: "Disponible",
    OCUP: "Ocupada",
    MANT: "Mantenimiento",
};
const estadoVariant = (e?: UnidadEstado) =>
    e === "DISP" ? "success" : e === "MANT" ? "warning" : e === "OCUP" ? "danger" : "muted";

/* =============== Tipos de Form =============== */
type FormUnidad = {
    id?: Unidad["id"];
    piso: number | string | "";
    numero: string;
    puerta?: string | null;
    estado: UnidadEstado;
    area_m2?: number | "" | null;
    dormitorios?: number | "" | null;
    banos?: number | "" | null;
    cover?: File | null;
};

/* =============== Componente =============== */

export default function UnidadesView() {
    // filtros / paginación
    const [q, setQ] = useState("");
    const qDebounced = useDebouncedValue(q, 300);

    // filtros avanzados
    const [bloqueFilter, setBloqueFilter] = useState<number | string | "">("");
    const [pisoFilter, setPisoFilter] = useState<number | string | "">("");
    const [estadoFilter, setEstadoFilter] = useState<UnidadEstado | "">("");
    const [dormMin, setDormMin] = useState<string>("");
    const [dormMax, setDormMax] = useState<string>("");
    const [banosMin, setBanosMin] = useState<string>("");
    const [banosMax, setBanosMax] = useState<string>("");

    const [ordering, setOrdering] = useState<string>("piso,numero");

    const [page, setPage] = useState(1);
    const [pageSize] = useState(10);
    const [total, setTotal] = useState(0);

    // datos
    const [items, setItems] = useState<Unidad[]>([]);
    const [loading, setLoading] = useState(true);
    const [error, setError] = useState<string | null>(null);

    // crear/editar
    const [showForm, setShowForm] = useState(false);
    const [saving, setSaving] = useState(false);
    const [editing, setEditing] = useState<FormUnidad | null>(null);
    const [removeCover, setRemoveCover] = useState(false);
    const [coverPreview, setCoverPreview] = useState<string | null>(null);

    // eliminar
    const [confirmId, setConfirmId] = useState<Unidad["id"] | null>(null);
    const [deleting, setDeleting] = useState(false);

    // detalle + visor imagen
    const [viewUnidad, setViewUnidad] = useState<Unidad | null>(null);
    const [imageModalUrl, setImageModalUrl] = useState<string | null>(null);

    // combos
    const [bloquesOptions, setBloquesOptions] = useState<Array<{ id: number | string; label: string }>>([]);
    const [bloquesLoading, setBloquesLoading] = useState(false);
    const [pisosOptions, setPisosOptions] = useState<Array<{ id: number | string; label: string }>>([]);
    const [pisosLoading, setPisosLoading] = useState(false);

    const reqSeqRef = useRef(0);
    const totalPages = useMemo(() => Math.max(1, Math.ceil(total / pageSize)), [total, pageSize]);

    /* ---------- fetch lista ---------- */
    const fetchList = useCallback(async () => {
        const mySeq = ++reqSeqRef.current;
        try {
            setLoading(true);
            const { items, total } = await listUnidades({
                q: qDebounced,
                page,
                pageSize,
                ordering,
                ...(pisoFilter ? { piso: pisoFilter } : {}),
                ...(estadoFilter ? { estado: estadoFilter } : {}),
                ...(dormMin !== "" ? { dormitoriosMin: Number(dormMin) } : {}),
                ...(dormMax !== "" ? { dormitoriosMax: Number(dormMax) } : {}),
                ...(banosMin !== "" ? { banosMin: Number(banosMin) } : {}),
                ...(banosMax !== "" ? { banosMax: Number(banosMax) } : {}),
            });
            if (mySeq !== reqSeqRef.current) return;
            setItems(items ?? []);
            setTotal(Number(total ?? 0));
            setError(null);
        } catch (e: any) {
            if (mySeq !== reqSeqRef.current) return;
            const msg = e?.message || "Error cargando unidades";
            setError(msg);
            toast.error(msg);
        } finally {
            if (mySeq === reqSeqRef.current) setLoading(false);
        }
    }, [qDebounced, page, pageSize, ordering, pisoFilter, estadoFilter, dormMin, dormMax, banosMin, banosMax]);

    useEffect(() => { fetchList(); }, [fetchList]);

    /* ---------- combos: bloques y pisos dependiente ---------- */
    const fetchBloques = useCallback(async () => {
        try {
            setBloquesLoading(true);
            const opts = await listBloquesLite();
            setBloquesOptions(opts);
        } catch (e: any) {
            toast.error(e?.message || "No se pudieron cargar bloques");
        } finally {
            setBloquesLoading(false);
        }
    }, []);
    useEffect(() => { fetchBloques(); }, [fetchBloques]);

    const fetchPisosFor = useCallback(async (bloqueId: number | string) => {
        try {
            setPisosLoading(true);
            const opts = await listPisosByBloqueLite(bloqueId);
            setPisosOptions(opts);
        } catch (e: any) {
            toast.error(e?.message || "No se pudieron cargar pisos");
        } finally {
            setPisosLoading(false);
        }
    }, []);

    // cuando cambie el bloque del filtro, recargar pisos y limpiar selección
    useEffect(() => {
        if (bloqueFilter) {
            fetchPisosFor(bloqueFilter);
        } else {
            setPisosOptions([]);
        }
        setPisoFilter("");
        setPage(1);
    }, [bloqueFilter, fetchPisosFor]);

    /* ---------- form helpers ---------- */
    const resetFormState = () => {
        setShowForm(false);
        setEditing(null);
        setRemoveCover(false);
        if (coverPreview) URL.revokeObjectURL(coverPreview);
        setCoverPreview(null);
    };

    const openCreate = () => {
        resetFormState();
        setEditing({
            piso: "",
            numero: "",
            puerta: "",
            estado: "DISP",
            area_m2: "",
            dormitorios: "",
            banos: "",
            cover: null,
        });
        setShowForm(true);
    };

    const openEdit = (u: Unidad) => {
        resetFormState();
        setEditing({
            id: u.id,
            piso: u.piso ?? "",
            numero: u.numero ?? "",
            puerta: u.puerta ?? "",
            estado: u.estado ?? "DISP",
            area_m2: u.area_m2 ?? "",
            dormitorios: u.dormitorios ?? "",
            banos: u.banos ?? "",
        });
        setCoverPreview(u.cover ?? null);
        // pre-cargar pisos del bloque si tu backend pasa bloque_id
        if (u.bloque_id) {
            fetchPisosFor(u.bloque_id);
        }
        setShowForm(true);
    };

    const openView = (u: Unidad) => setViewUnidad(u);

    const onChangeCover = (file: File | null) => {
        setEditing((s) => ({ ...s!, cover: file }));
        setRemoveCover(false);
        if (coverPreview) URL.revokeObjectURL(coverPreview);
        setCoverPreview(file ? URL.createObjectURL(file) : null);
    };

    const onSubmit = async (e: React.FormEvent) => {
        e.preventDefault();
        if (!editing) return;

        if (!editing.piso) {
            toast.error("Selecciona un piso.");
            return;
        }
        if (!editing.numero?.trim()) {
            toast.error("El número es obligatorio.");
            return;
        }

        setSaving(true);
        try {
            if (editing.id) {
                const body: any = {
                    piso: editing.piso,
                    numero: editing.numero,
                    puerta: editing.puerta ?? "",
                    estado: editing.estado,
                    area_m2: editing.area_m2 === "" ? null : Number(editing.area_m2),
                    dormitorios: editing.dormitorios === "" ? null : Number(editing.dormitorios),
                    banos: editing.banos === "" ? null : Number(editing.banos),
                };
                if (editing.cover) body.cover = editing.cover;
                else if (removeCover) body.cover = null;

                const p = updateUnidad(editing.id, body, { partial: true });
                toast.promise(p, {
                    loading: "Actualizando unidad…",
                    success: "Unidad actualizada",
                    error: (err) => err?.message || "Error al actualizar",
                });
                await p;
            } else {
                const body: any = {
                    piso: editing.piso,
                    numero: editing.numero,
                    puerta: editing.puerta ?? "",
                    estado: editing.estado,
                    area_m2: editing.area_m2 === "" ? null : Number(editing.area_m2),
                    dormitorios: editing.dormitorios === "" ? null : Number(editing.dormitorios),
                    banos: editing.banos === "" ? null : Number(editing.banos),
                };
                if (editing.cover) body.cover = editing.cover;

                const p = createUnidad(body);
                toast.promise(p, {
                    loading: "Creando unidad…",
                    success: "Unidad creada",
                    error: (err) => err?.message || "Error al crear",
                });
                await p;
                setPage(1);
            }
            resetFormState();
            await fetchList();
        } finally {
            setSaving(false);
        }
    };

    /* ---------- delete ---------- */
    const unidadToDelete = confirmId != null ? items.find((i) => i.id === confirmId) : null;

    const onDelete = async () => {
        if (!confirmId) return;
        const id = confirmId;
        setDeleting(true);
        try {
            const p = deleteUnidad(id);
            toast.promise(p, {
                loading: "Eliminando…",
                success: "Unidad eliminada",
                error: (err) => err?.message || "Error al eliminar",
            });
            await p;
            setConfirmId(null);
            const nextCount = total - 1;
            const nextPage = Math.min(page, Math.max(1, Math.ceil(nextCount / pageSize)));
            setPage(nextPage);
            await fetchList();
        } finally {
            setDeleting(false);
        }
    };

    /* ---------- visor imagen ---------- */
    const openImage = (url?: string | null) => { if (url) setImageModalUrl(url); };
    const closeImage = () => setImageModalUrl(null);

    /* =============== Render =============== */

    return (
        <div className="mt-6">
            {/* Toolbar & filtros */}
            <div className="flex flex-col gap-3 sm:flex-row sm:items-end sm:justify-between">
                <div className="grid w-full grid-cols-1 gap-2 sm:w-auto sm:grid-cols-2 md:grid-cols-5">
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
                            onChange={(e) => { setQ(e.target.value); setPage(1); }}
                            placeholder="Buscar por número, puerta, piso, bloque…"
                            className="w-full rounded-2xl border px-10 py-2 text-sm outline-none focus:ring-2 focus:ring-black/10"
                        />
                    </div>

                    {/* bloque */}
                    <select
                        value={bloqueFilter}
                        onChange={(e) => {
                            const v = e.target.value;
                            setBloqueFilter(v === "" ? "" : Number(v));
                        }}
                        className="w-full rounded-2xl border px-3 py-2 text-sm outline-none focus:ring-2 focus:ring-black/10"
                        title="Filtrar por bloque"
                    >
                        <option value="">{bloquesLoading ? "Cargando bloques…" : "Todos los bloques"}</option>
                        {bloquesOptions.map((b) => (
                            <option key={b.id} value={String(b.id)}>{b.label}</option>
                        ))}
                    </select>

                    {/* piso (depende de bloque) */}
                    <select
                        value={pisoFilter}
                        onChange={(e) => { setPisoFilter(e.target.value === "" ? "" : Number(e.target.value)); setPage(1); }}
                        className="w-full rounded-2xl border px-3 py-2 text-sm outline-none focus:ring-2 focus:ring-black/10"
                        title="Filtrar por piso"
                        disabled={!bloqueFilter || pisosLoading}
                    >
                        <option value="">{!bloqueFilter ? "Selecciona bloque…" : (pisosLoading ? "Cargando pisos…" : "Todos los pisos")}</option>
                        {pisosOptions.map((p) => (
                            <option key={p.id} value={String(p.id)}>{p.label}</option>
                        ))}
                    </select>

                    {/* estado */}
                    <select
                        value={estadoFilter}
                        onChange={(e) => { setEstadoFilter(e.target.value as UnidadEstado | ""); setPage(1); }}
                        className="w-full rounded-2xl border px-3 py-2 text-sm outline-none focus:ring-2 focus:ring-black/10"
                        title="Estado"
                    >
                        <option value="">Todos los estados</option>
                        <option value="DISP">Disponible</option>
                        <option value="OCUP">Ocupada</option>
                        <option value="MANT">Mantenimiento</option>
                    </select>

                    {/* dorms/baños rápidos */}
                    <div className="grid grid-cols-2 gap-2">
                        <input
                            type="number"
                            inputMode="numeric"
                            placeholder="Dorm. min"
                            value={dormMin}
                            onChange={(e) => { setDormMin(e.target.value); setPage(1); }}
                            className="w-full rounded-2xl border px-3 py-2 text-sm outline-none focus:ring-2 focus:ring-black/10"
                        />
                        <input
                            type="number"
                            inputMode="numeric"
                            placeholder="Dorm. max"
                            value={dormMax}
                            onChange={(e) => { setDormMax(e.target.value); setPage(1); }}
                            className="w-full rounded-2xl border px-3 py-2 text-sm outline-none focus:ring-2 focus:ring-black/10"
                        />
                    </div>
                    <div className="grid grid-cols-2 gap-2 md:col-span-1">
                        <input
                            type="number"
                            inputMode="numeric"
                            placeholder="Baños min"
                            value={banosMin}
                            onChange={(e) => { setBanosMin(e.target.value); setPage(1); }}
                            className="w-full rounded-2xl border px-3 py-2 text-sm outline-none focus:ring-2 focus:ring-black/10"
                        />
                        <input
                            type="number"
                            inputMode="numeric"
                            placeholder="Baños max"
                            value={banosMax}
                            onChange={(e) => { setBanosMax(e.target.value); setPage(1); }}
                            className="w-full rounded-2xl border px-3 py-2 text-sm outline-none focus:ring-2 focus:ring-black/10"
                        />
                    </div>
                </div>

                <div className="flex items-center gap-2">
                    <select
                        value={ordering}
                        onChange={(e) => { setOrdering(e.target.value); setPage(1); }}
                        className="w-full rounded-2xl border px-3 py-2 text-sm outline-none focus:ring-2 focus:ring-black/10 sm:w-56"
                        title="Ordenar por"
                    >
                        <option value="piso,numero">Ordenar: Piso, Número (asc)</option>
                        <option value="-numero">Ordenar: Número (desc)</option>
                        <option value="dormitorios">Ordenar: Dormitorios (asc)</option>
                        <option value="-dormitorios">Ordenar: Dormitorios (desc)</option>
                        <option value="banos">Ordenar: Baños (asc)</option>
                        <option value="-banos">Ordenar: Baños (desc)</option>
                        <option value="id">Ordenar: ID (asc)</option>
                        <option value="-id">Ordenar: ID (desc)</option>
                    </select>

                    <Badge>{total} unidades</Badge>
                    <button
                        onClick={openCreate}
                        className="inline-flex items-center gap-2 rounded-2xl border px-3 py-2 text-sm font-medium transition hover:bg-black hover:text-white"
                    >
                        <svg className="h-4 w-4" viewBox="0 0 24 24" fill="none" stroke="currentColor">
                            <path d="M12 5v14M5 12h14" strokeWidth="1.5" />
                        </svg>
                        Nueva unidad
                    </button>
                </div>
            </div>

            {/* Tabla / Cards */}
            <div className="mt-4">
                {loading ? (
                    <div className="flex items-center gap-2 text-sm text-gray-500">
                        <Spinner /> Cargando unidades…
                    </div>
                ) : error ? (
                    <div className="text-sm text-red-600">Error: {error}</div>
                ) : items.length === 0 ? (
                    <div className="rounded-2xl border p-6 text-sm text-gray-600">No hay unidades.</div>
                ) : (
                    <>
                        {/* Desktop table */}
                        <div className="hidden rounded-2xl border md:block">
                            <div className="max-h=[60vh] overflow-y-auto overscroll-contain" style={{ scrollbarGutter: "stable" }}>
                                <table className="w-full text-sm">
                                    <thead className="sticky top-0 z-10 bg-gray-50 text-left text-gray-600 shadow-sm">
                                    <tr>
                                        <th className="px-4 py-2">Portada</th>
                                        <th className="px-4 py-2">Número</th>
                                        <th className="px-4 py-2">Piso</th>
                                        <th className="px-4 py-2">Bloque</th>
                                        <th className="px-4 py-2">Estado</th>
                                        <th className="px-4 py-2">Dorms</th>
                                        <th className="px-4 py-2">Baños</th>
                                        <th className="px-4 py-2">Área (m²)</th>
                                        <th className="w-56 px-4 py-2 text-right">Acciones</th>
                                    </tr>
                                    </thead>
                                    <tbody>
                                    {items.map((u) => (
                                        <tr key={u.id} className="border-t">
                                            <td className="px-4 py-2">
                                                <button
                                                    type="button"
                                                    className="group block h-12 w-20 overflow-hidden rounded border bg-gray-50 focus:outline-none focus:ring-2 focus:ring-black/10"
                                                    onClick={() => openImage(u.cover)}
                                                    title={u.cover ? "Ver portada" : "Sin imagen"}
                                                >
                                                    {u.cover ? (
                                                        <img src={u.cover} alt="cover" className="h-full w-full object-cover transition group-hover:scale-[1.03]" />
                                                    ) : (
                                                        <div className="flex h-full w-full items-center justify-center text-[10px] text-gray-400">Sin imagen</div>
                                                    )}
                                                </button>
                                            </td>
                                            <td className="px-4 py-2 font-medium text-gray-900">{u.numero}</td>
                                            <td className="px-4 py-2">{u.piso_nombre ?? u.piso}</td>
                                            <td className="px-4 py-2">{u.bloque_nombre ?? "—"}</td>
                                            <td className="px-4 py-2">
                                                <Badge variant={estadoVariant(u.estado)}>{ESTADO_LABEL[u.estado]}</Badge>
                                            </td>
                                            <td className="px-4 py-2">{u.dormitorios ?? "—"}</td>
                                            <td className="px-4 py-2">{u.banos ?? "—"}</td>
                                            <td className="px-4 py-2">{u.area_m2 ?? "—"}</td>
                                            <td className="px-4 py-2">
                                                <div className="flex items-center justify-end gap-4">
                                                    <button
                                                        className="inline-flex items-center gap-1.5 text-gray-700 hover:text-black hover:underline"
                                                        onClick={() => openView(u)}
                                                        title="Ver detalle"
                                                    >
                                                        <IconEye className="h-4 w-4" />
                                                        <span>Ver</span>
                                                    </button>
                                                    <button
                                                        className="inline-flex items-center gap-1.5 text-gray-700 hover:text-black hover:underline"
                                                        onClick={() => openEdit(u)}
                                                    >
                                                        <IconEdit className="h-4 w-4" />
                                                        <span>Editar</span>
                                                    </button>
                                                    <button
                                                        className="inline-flex items-center gap-1.5 text-red-600 hover:underline"
                                                        onClick={() => setConfirmId(u.id)}
                                                    >
                                                        <IconTrash className="h-4 w-4" />
                                                        <span>Eliminar</span>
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
                            {items.map((u) => (
                                <div key={u.id} className="rounded-2xl border p-3">
                                    <button
                                        type="button"
                                        className="mb-2 block h-28 w-full overflow-hidden rounded-xl border bg-gray-50 focus:outline-none focus:ring-2 focus:ring-black/10"
                                        onClick={() => openImage(u.cover)}
                                        title={u.cover ? "Ver portada" : "Sin imagen"}
                                    >
                                        {u.cover ? (
                                            <img src={u.cover} alt="cover" className="h-full w-full object-cover" />
                                        ) : (
                                            <div className="flex h-full w-full items-center justify-center text-[10px] text-gray-400">Sin imagen</div>
                                        )}
                                    </button>

                                    <div className="flex items-start justify-between gap-3">
                                        <div>
                                            <div className="text-sm font-semibold text-gray-900">
                                                {u.numero} <span className="text-gray-500">· {u.piso_nombre ?? `Piso ${u.piso}`}</span>
                                            </div>
                                            <div className="text-xs text-gray-600">{u.bloque_nombre ?? "—"}</div>
                                            <div className="mt-1 text-xs">
                                                <Badge variant={estadoVariant(u.estado)}>{ESTADO_LABEL[u.estado]}</Badge>
                                            </div>
                                            <div className="mt-1 grid grid-cols-3 gap-2 text-xs text-gray-700">
                                                <span>✦ Dorms: {u.dormitorios ?? "—"}</span>
                                                <span>✦ Baños: {u.banos ?? "—"}</span>
                                                <span>✦ Área: {u.area_m2 ?? "—"} m²</span>
                                            </div>
                                        </div>
                                        <div className="flex flex-col items-end gap-1 text-xs">
                                            <button className="inline-flex items-center gap-1.5 text-gray-700 hover:text-black hover:underline" onClick={() => openView(u)}>
                                                <IconEye className="h-4 w-4" />
                                                Ver
                                            </button>
                                            <button className="inline-flex items-center gap-1.5 text-gray-700 hover:text-black hover:underline" onClick={() => openEdit(u)}>
                                                <IconEdit className="h-4 w-4" />
                                                Editar
                                            </button>
                                            <button className="inline-flex items-center gap-1.5 text-red-600 hover:underline" onClick={() => setConfirmId(u.id)}>
                                                <IconTrash className="h-4 w-4" />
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

            {/* Modal Crear/Editar */}
            {showForm && editing && (
                <div
                    className="fixed inset-0 z-50 grid place-items-center bg-black/40 p-4"
                    role="dialog"
                    aria-modal="true"
                    onKeyDown={(e) => e.key === "Escape" && resetFormState()}
                >
                    <div className="w-full max-w-md rounded-2xl bg-white p-5 shadow-lg">
                        <div className="flex items-center justify-between">
                            <h3 className="text-lg font-semibold">{editing.id ? "Editar unidad" : "Nueva unidad"}</h3>
                            <button className="rounded-full p-1 text-gray-500 hover:bg-gray-100" onClick={resetFormState} aria-label="Cerrar">✕</button>
                        </div>

                        <form className="mt-3 space-y-3" onSubmit={onSubmit}>
                            {/* Piso (si quieres, puedes añadir selector de bloque arriba y luego piso dependiente) */}
                            <div>
                                <label className="text-sm text-gray-700">Piso</label>
                                <select
                                    className="mt-1 w-full rounded-xl border px-3 py-2 text-sm outline-none focus:ring-2 focus:ring-black/10"
                                    value={editing.piso}
                                    onChange={(e) => setEditing((s) => ({ ...s!, piso: e.target.value === "" ? "" : Number(e.target.value) }))}
                                    required
                                >
                                    <option value="">{pisosLoading ? "Cargando pisos…" : "— Selecciona un piso —"}</option>
                                    {pisosOptions.map((p) => (
                                        <option key={p.id} value={String(p.id)}>{p.label}</option>
                                    ))}
                                </select>
                                {!pisosOptions.length && (
                                    <p className="mt-1 text-xs text-amber-600">Sugerencia: filtra por bloque arriba para cargar pisos.</p>
                                )}
                            </div>

                            <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
                                <div>
                                    <label className="text-sm text-gray-700">Número</label>
                                    <input
                                        className="mt-1 w-full rounded-xl border px-3 py-2 text-sm outline-none focus:ring-2 focus:ring-black/10"
                                        value={editing.numero}
                                        onChange={(e) => setEditing((s) => ({ ...s!, numero: e.target.value }))}
                                        placeholder="Ej: A-101"
                                        required
                                    />
                                </div>
                                <div>
                                    <label className="text-sm text-gray-700">Puerta (opcional)</label>
                                    <input
                                        className="mt-1 w-full rounded-xl border px-3 py-2 text-sm outline-none focus:ring-2 focus:ring-black/10"
                                        value={editing.puerta ?? ""}
                                        onChange={(e) => setEditing((s) => ({ ...s!, puerta: e.target.value }))}
                                        placeholder="Ej: Noreste"
                                    />
                                </div>
                            </div>

                            <div className="grid grid-cols-1 gap-3 sm:grid-cols-3">
                                <div>
                                    <label className="text-sm text-gray-700">Estado</label>
                                    <select
                                        className="mt-1 w-full rounded-xl border px-3 py-2 text-sm outline-none focus:ring-2 focus:ring-black/10"
                                        value={editing.estado}
                                        onChange={(e) => setEditing((s) => ({ ...s!, estado: e.target.value as UnidadEstado }))}
                                        required
                                    >
                                        <option value="DISP">Disponible</option>
                                        <option value="OCUP">Ocupada</option>
                                        <option value="MANT">Mantenimiento</option>
                                    </select>
                                </div>
                                <div>
                                    <label className="text-sm text-gray-700">Dormitorios</label>
                                    <input
                                        type="number"
                                        className="mt-1 w-full rounded-xl border px-3 py-2 text-sm outline-none focus:ring-2 focus:ring-black/10"
                                        value={editing.dormitorios ?? ""}
                                        onChange={(e) => setEditing((s) => ({ ...s!, dormitorios: e.target.value === "" ? "" : Number(e.target.value) }))}
                                        placeholder="Ej: 2"
                                    />
                                </div>
                                <div>
                                    <label className="text-sm text-gray-700">Baños</label>
                                    <input
                                        type="number"
                                        className="mt-1 w-full rounded-xl border px-3 py-2 text-sm outline-none focus:ring-2 focus:ring-black/10"
                                        value={editing.banos ?? ""}
                                        onChange={(e) => setEditing((s) => ({ ...s!, banos: e.target.value === "" ? "" : Number(e.target.value) }))}
                                        placeholder="Ej: 1"
                                    />
                                </div>
                            </div>

                            <div>
                                <label className="text-sm text-gray-700">Área (m²)</label>
                                <input
                                    type="number"
                                    step="0.01"
                                    className="mt-1 w-full rounded-xl border px-3 py-2 text-sm outline-none focus:ring-2 focus:ring-black/10"
                                    value={editing.area_m2 ?? ""}
                                    onChange={(e) => setEditing((s) => ({ ...s!, area_m2: e.target.value === "" ? "" : Number(e.target.value) }))}
                                    placeholder="Ej: 78.5"
                                />
                            </div>

                            {/* Portada */}
                            <div>
                                <label className="text-sm text-gray-700">Portada</label>
                                <div className="mt-1 flex items-center gap-3">
                                    <button
                                        type="button"
                                        className="h-16 w-24 overflow-hidden rounded border bg-gray-50 focus:outline-none focus:ring-2 focus:ring-black/10"
                                        onClick={() => openImage(coverPreview ?? undefined)}
                                        title={coverPreview ? "Ver portada" : "Sin imagen"}
                                    >
                                        {coverPreview ? (
                                            <img src={coverPreview} alt="cover" className="h-full w-full object-cover" />
                                        ) : (
                                            <div className="flex h-full w-full items-center justify-center text-xs text-gray-400">Sin imagen</div>
                                        )}
                                    </button>
                                    <div className="flex-1">
                                        <input
                                            type="file"
                                            accept="image/*"
                                            className="w-full rounded-xl border px-3 py-2 text-sm"
                                            onChange={(e) => onChangeCover(e.target.files?.[0] ?? null)}
                                        />
                                        <div className="mt-2 flex items-center gap-3">
                                            <label className="inline-flex items-center gap-2 text-sm text-gray-700">
                                                <input
                                                    type="checkbox"
                                                    className="h-4 w-4"
                                                    checked={removeCover}
                                                    onChange={(e) => { setRemoveCover(e.target.checked); if (e.target.checked) onChangeCover(null); }}
                                                    disabled={!editing.id && !editing.cover}
                                                    title="Quitar portada"
                                                />
                                                Quitar portada
                                            </label>
                                            {editing.cover && (
                                                <button type="button" className="rounded-xl border px-2 py-1 text-xs" onClick={() => onChangeCover(null)}>
                                                    Limpiar selección
                                                </button>
                                            )}
                                        </div>
                                        <p className="mt-1 text-xs text-gray-500">JPG/PNG. Si marcas “Quitar portada”, se eliminará.</p>
                                    </div>
                                </div>
                            </div>

                            <div className="mt-2 flex justify-end gap-2">
                                <button type="button" className="rounded-xl border px-3 py-2 text-sm" onClick={resetFormState}>
                                    Cancelar
                                </button>
                                <button
                                    disabled={saving}
                                    className="inline-flex items-center gap-2 rounded-xl border px-3 py-2 text-sm transition hover:bg-black hover:text-white disabled:opacity-50"
                                >
                                    {saving && <Spinner />} Guardar
                                </button>
                            </div>
                        </form>
                    </div>
                </div>
            )}

            {/* Modal Ver Detalle */}
            {viewUnidad && (
                <div
                    className="fixed inset-0 z-50 grid place-items-center bg-black/40 p-4"
                    role="dialog"
                    aria-modal="true"
                    onKeyDown={(e) => e.key === "Escape" && setViewUnidad(null)}
                >
                    <div className="w-full max-w-lg rounded-2xl bg-white p-5 shadow-lg">
                        <div className="flex items-center justify-between">
                            <h3 className="text-lg font-semibold">Detalle de unidad</h3>
                            <button className="rounded-full p-1 text-gray-500 hover:bg-gray-100" onClick={() => setViewUnidad(null)} aria-label="Cerrar">✕</button>
                        </div>

                        <div className="mt-3 grid gap-3">
                            <button
                                type="button"
                                className="h-40 w-full overflow-hidden rounded-xl border bg-gray-50 focus:outline-none focus:ring-2 focus:ring-black/10"
                                onClick={() => openImage(viewUnidad.cover ?? undefined)}
                                title={viewUnidad.cover ? "Ver portada" : "Sin imagen"}
                            >
                                {viewUnidad.cover ? (
                                    <img src={viewUnidad.cover} alt="cover" className="h-full w-full object-cover" />
                                ) : (
                                    <div className="flex h-full w-full items-center justify-center text-sm text-gray-400">Sin imagen</div>
                                )}
                            </button>

                            <dl className="space-y-2 text-sm">
                                <div className="grid grid-cols-3 gap-2">
                                    <dt className="text-gray-500">Número</dt>
                                    <dd className="col-span-2 font-medium text-gray-900">{viewUnidad.numero}</dd>
                                </div>
                                <div className="grid grid-cols-3 gap-2">
                                    <dt className="text-gray-500">Piso</dt>
                                    <dd className="col-span-2">{viewUnidad.piso_nombre ?? viewUnidad.piso}</dd>
                                </div>
                                <div className="grid grid-cols-3 gap-2">
                                    <dt className="text-gray-500">Bloque</dt>
                                    <dd className="col-span-2">{viewUnidad.bloque_nombre ?? "—"}</dd>
                                </div>
                                <div className="grid grid-cols-3 gap-2">
                                    <dt className="text-gray-500">Estado</dt>
                                    <dd className="col-span-2"><Badge variant={estadoVariant(viewUnidad.estado)}>{ESTADO_LABEL[viewUnidad.estado]}</Badge></dd>
                                </div>
                                <div className="grid grid-cols-3 gap-2">
                                    <dt className="text-gray-500">Puerta</dt>
                                    <dd className="col-span-2">{viewUnidad.puerta ?? "—"}</dd>
                                </div>
                                <div className="grid grid-cols-3 gap-2">
                                    <dt className="text-gray-500">Dimensiones</dt>
                                    <dd className="col-span-2">
                                        {viewUnidad.area_m2 ?? "—"} m² · {viewUnidad.dormitorios ?? "—"} dorm · {viewUnidad.banos ?? "—"} baños
                                    </dd>
                                </div>
                            </dl>

                            <div className="mt-2 flex justify-end">
                                <button className="rounded-xl border px-3 py-2 text-sm" onClick={() => setViewUnidad(null)}>
                                    Cerrar
                                </button>
                            </div>
                        </div>
                    </div>
                </div>
            )}

            {/* Modal Visor de Imagen (Lightbox) */}
            {imageModalUrl && (
                <div
                    className="fixed inset-0 z-50 flex items-center justify-center bg-black/80 p-4"
                    role="dialog"
                    aria-modal="true"
                    onClick={closeImage}
                    onKeyDown={(e) => e.key === "Escape" && closeImage()}
                >
                    <img
                        src={imageModalUrl}
                        alt="portada"
                        className="max-h-[85vh] max-w-[90vw] rounded-xl shadow-2xl"
                        onClick={(e) => e.stopPropagation()}
                    />
                    <button
                        className="absolute right-4 top-4 rounded-full bg-white/10 p-2 text-white backdrop-blur hover:bg-white/20"
                        onClick={closeImage}
                        aria-label="Cerrar imagen"
                    >
                        ✕
                    </button>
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
                            <h3 className="text-lg font-semibold">Eliminar unidad</h3>
                            <button className="rounded-full p-1 text-gray-500 hover:bg-gray-100" onClick={() => setConfirmId(null)} aria-label="Cerrar">✕</button>
                        </div>
                        <p className="mt-2 text-sm text-gray-600">
                            ¿Seguro que deseas eliminar <b>{unidadToDelete?.numero}</b>
                            {unidadToDelete?.piso_nombre ? ` (${unidadToDelete.piso_nombre})` : ""}? Esta acción no se puede deshacer.
                        </p>
                        <div className="mt-4 flex justify-end gap-2">
                            <button className="rounded-xl border px-3 py-2 text-sm" onClick={() => setConfirmId(null)}>
                                Cancelar
                            </button>
                            <button
                                className="inline-flex items-center gap-2 rounded-xl border px-3 py-2 text-sm text-red-600 hover:bg-red-50 disabled:opacity-50"
                                onClick={onDelete}
                                disabled={deleting}
                            >
                                {deleting && <Spinner />} Eliminar
                            </button>
                        </div>
                    </div>
                </div>
            )}
        </div>
    );

    /* ======== Iconos sencillos ======== */
    function IconEdit(props: React.SVGProps<SVGSVGElement>) {
        return (
            <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" {...props}>
                <path strokeWidth="1.5" strokeLinecap="round" strokeLinejoin="round" d="M16.862 3.487a2.121 2.121 0 1 1 3 3L8.5 17.85 4 19l1.15-4.5L16.862 3.487z" />
            </svg>
        );
    }
    function IconTrash(props: React.SVGProps<SVGSVGElement>) {
        return (
            <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" {...props}>
                <path strokeWidth="1.5" strokeLinecap="round" strokeLinejoin="round" d="M6 7h12M9 7V5a1 1 0 0 1 1-1h4a1 1 0 0 1 1 1v2m-7 0v10a2 2 0 0 0 2 2h2a2 2 0 0 0 2-2V7" />
            </svg>
        );
    }
    function IconEye(props: React.SVGProps<SVGSVGElement>) {
        return (
            <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" {...props}>
                <path strokeWidth="1.5" d="M1 12s4-7 11-7 11 7 11 7-4 7-11 7S1 12 1 12Z" />
                <circle cx="12" cy="12" r="3" strokeWidth="1.5" />
            </svg>
        );
    }
}
