// src/views/finanzas/ConfigView.tsx
import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { toast } from "sonner";
import {
    listConfigs,
    createConfig,
    updateConfig,
    deleteConfig,
    setConfigActive,
    type ConfiguracionExpensa,
    type Alcance,
    type Periodicidad,
} from "../../services/config";

// 👇 asumo que ya tienes estos servicios (similar a BloquesView ejemplo)
import { listBloques, listUnidades, type Bloque, type Unidad } from "../../services/estructura";

// ================= Helpers =================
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

const Badge = ({ children }: { children: React.ReactNode }) => (
    <span className="inline-flex items-center rounded-full bg-gray-100 px-2 py-0.5 text-xs text-gray-700">
    {children}
  </span>
);

// ================= Tipos de Form =================
type FormConfig = {
    id?: number;
    alcance: Alcance;
    bloque: number | null;
    unidad: number | null;
    nombre: string;
    periodicidad: Periodicidad;
    monto_base: string;        // string para decimal
    dia_vencimiento: number;
    dias_gracia: number;
    recargo_mora_pct: string;  // %
    recargo_mora_fijo: string; // Bs
    activo: boolean;
};

// ================= Componente =================
export default function ConfigView() {
    // filtros / paginación
    const [q, setQ] = useState("");
    const qDebounced = useDebouncedValue(q, 300);
    const [ordering, setOrdering] = useState<string>("-created_at");

    const [page, setPage] = useState(1);
    const [pageSize] = useState(10);
    const [total, setTotal] = useState(0);

    // datos
    const [items, setItems] = useState<ConfiguracionExpensa[]>([]);
    const [loading, setLoading] = useState(true);
    const [error, setError] = useState<string | null>(null);

    // selects dependientes
    const [bloques, setBloques] = useState<Bloque[]>([]);
    const [unidades, setUnidades] = useState<Unidad[]>([]);
    const [loadingLookups, setLoadingLookups] = useState(false);

    // crear/editar
    const [showForm, setShowForm] = useState(false);
    const [saving, setSaving] = useState(false);
    const [editing, setEditing] = useState<FormConfig | null>(null);

    // eliminar
    const [confirmId, setConfirmId] = useState<number | null>(null);
    const [deleting, setDeleting] = useState(false);

    const totalPages = useMemo(() => Math.max(1, Math.ceil(total / pageSize)), [total, pageSize]);
    const reqSeqRef = useRef(0);

    // ------- cargar listados -------
    const fetchList = useCallback(async () => {
        const mySeq = ++reqSeqRef.current;
        try {
            setLoading(true);
            const { items, total } = await listConfigs({
                q: qDebounced,
                page,
                pageSize,
                ordering: ordering as any,
            });
            if (mySeq !== reqSeqRef.current) return;
            setItems(items ?? []);
            setTotal(Number(total ?? 0));
            setError(null);
        } catch (e: any) {
            if (mySeq !== reqSeqRef.current) return;
            const msg = e?.message || "Error cargando configuraciones";
            setError(msg);
            toast.error(msg);
        } finally {
            if (mySeq === reqSeqRef.current) setLoading(false);
        }
    }, [qDebounced, page, pageSize, ordering]);

    useEffect(() => {
        fetchList();
    }, [fetchList]);

    // ------- lookups (bloques/unidades) -------
    const fetchLookups = useCallback(async () => {
        setLoadingLookups(true);
        try {
            // Puedes agregar paginación si tu backend lo pide. Aquí traigo las primeras 100.
            const [b, u] = await Promise.all([
                listBloques({ page: 1, pageSize: 100, ordering: "nombre" }),
                listUnidades({ page: 1, pageSize: 100, ordering: "numero" }),
            ]);
            setBloques(b.items ?? []);
            setUnidades(u.items ?? []);
        } catch (e: any) {
            toast.error(e?.message || "Error cargando catálogos");
        } finally {
            setLoadingLookups(false);
        }
    }, []);

    useEffect(() => {
        // cargar catálogos una sola vez cuando se abra el formulario
        if (showForm) fetchLookups();
    }, [showForm, fetchLookups]);

    // ------- helpers formulario -------
    const resetForm = () => {
        setShowForm(false);
        setEditing(null);
    };

    const openCreate = () => {
        setEditing({
            alcance: "GLOBAL",
            bloque: null,
            unidad: null,
            nombre: "",
            periodicidad: "MENSUAL",
            monto_base: "0.00",
            dia_vencimiento: 10,
            dias_gracia: 0,
            recargo_mora_pct: "0.00",
            recargo_mora_fijo: "0.00",
            activo: true,
        });
        setShowForm(true);
    };

    const openEdit = (c: ConfiguracionExpensa) => {
        setEditing({
            id: c.id,
            alcance: c.alcance,
            bloque: c.bloque,
            unidad: c.unidad,
            nombre: c.nombre,
            periodicidad: c.periodicidad,
            monto_base: c.monto_base,
            dia_vencimiento: c.dia_vencimiento,
            dias_gracia: c.dias_gracia,
            recargo_mora_pct: c.recargo_mora_pct,
            recargo_mora_fijo: c.recargo_mora_fijo,
            activo: c.activo,
        });
        setShowForm(true);
    };

    const validateForm = (f: FormConfig): string | null => {
        if (!f.nombre?.trim()) return "El nombre es obligatorio.";
        if (f.alcance === "BLOQUE" && !f.bloque) return "Debes seleccionar un bloque.";
        if (f.alcance === "UNIDAD" && !f.unidad) return "Debes seleccionar una unidad.";
        const dv = Number(f.dia_vencimiento);
        if (Number.isNaN(dv) || dv < 1 || dv > 31) return "Día de vencimiento debe ser 1–31.";
        return null;
    };

    const onSubmit = async (e: React.FormEvent) => {
        e.preventDefault();
        if (!editing) return;
        const err = validateForm(editing);
        if (err) {
            toast.error(err);
            return;
        }
        setSaving(true);
        try {
            if (editing.id) {
                const p = updateConfig(
                    editing.id,
                    {
                        alcance: editing.alcance,
                        bloque: editing.alcance === "BLOQUE" ? editing.bloque! : undefined,
                        unidad: editing.alcance === "UNIDAD" ? editing.unidad! : undefined,
                        nombre: editing.nombre,
                        periodicidad: editing.periodicidad,
                        monto_base: editing.monto_base,
                        dia_vencimiento: editing.dia_vencimiento,
                        dias_gracia: editing.dias_gracia,
                        recargo_mora_pct: editing.recargo_mora_pct,
                        recargo_mora_fijo: editing.recargo_mora_fijo,
                        activo: editing.activo,
                    },
                    { partial: true }
                );
                toast.promise(p, {
                    loading: "Actualizando configuración…",
                    success: "Configuración actualizada",
                    error: (err) => err?.message || "Error al actualizar",
                });
                await p;
            } else {
                const p = createConfig({
                    alcance: editing.alcance,
                    nombre: editing.nombre,
                    monto_base: editing.monto_base,
                    periodicidad: editing.periodicidad,
                    bloque: editing.alcance === "BLOQUE" ? editing.bloque! : undefined,
                    unidad: editing.alcance === "UNIDAD" ? editing.unidad! : undefined,
                    dia_vencimiento: editing.dia_vencimiento,
                    dias_gracia: editing.dias_gracia,
                    recargo_mora_pct: editing.recargo_mora_pct,
                    recargo_mora_fijo: editing.recargo_mora_fijo,
                    activo: editing.activo,
                });
                toast.promise(p, {
                    loading: "Creando configuración…",
                    success: "Configuración creada",
                    error: (err) => err?.message || "Error al crear",
                });
                await p;
                setPage(1);
            }
            resetForm();
            await fetchList();
        } finally {
            setSaving(false);
        }
    };

    // ------- activar/desactivar -------
    const onToggleActive = async (c: ConfiguracionExpensa) => {
        const p = setConfigActive(c.id, !c.activo);
        toast.promise(p, {
            loading: (c.activo ? "Desactivando" : "Activando") + "…",
            success: "Estado actualizado",
            error: (err) => err?.message || "Error actualizando estado",
        });
        await p;
        await fetchList();
    };

    // ------- eliminar -------
    const cfgToDelete = confirmId != null ? items.find((i) => i.id === confirmId) : null;
    const onDelete = async () => {
        if (!confirmId) return;
        const id = confirmId;
        setDeleting(true);
        try {
            const p = deleteConfig(id);
            toast.promise(p, {
                loading: "Eliminando…",
                success: "Configuración eliminada",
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

    // ================ Render ================
    return (
        <div className="mt-6">
            {/* Toolbar */}
            <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
                <div className="flex w-full flex-col gap-2 sm:w-auto sm:flex-row sm:items-center">
                    {/* search */}
                    <div className="relative w-full sm:w-96">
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
                            placeholder="Buscar por nombre…"
                            className="w-full rounded-2xl border px-10 py-2 text-sm outline-none focus:ring-2 focus:ring-black/10"
                        />
                    </div>

                    {/* ordering */}
                    <select
                        value={ordering}
                        onChange={(e) => {
                            setOrdering(e.target.value);
                            setPage(1);
                        }}
                        className="w-full rounded-2xl border px-3 py-2 text-sm outline-none focus:ring-2 focus:ring-black/10 sm:w-64"
                        title="Ordenar por"
                    >
                        <option value="-created_at">Ordenar: Recientes</option>
                        <option value="created_at">Ordenar: Antiguas</option>
                        <option value="nombre">Ordenar: Nombre (A→Z)</option>
                        <option value="-nombre">Ordenar: Nombre (Z→A)</option>
                        <option value="-monto_base">Ordenar: Monto base (desc)</option>
                        <option value="monto_base">Ordenar: Monto base (asc)</option>
                        <option value="-dia_vencimiento">Ordenar: Vencimiento (desc)</option>
                        <option value="dia_vencimiento">Ordenar: Vencimiento (asc)</option>
                    </select>
                </div>

                <div className="flex items-center gap-2">
                    <Badge>{total} configuraciones</Badge>
                    <button
                        onClick={openCreate}
                        className="inline-flex items-center gap-2 rounded-2xl border px-3 py-2 text-sm font-medium transition hover:bg-black hover:text-white"
                    >
                        <svg className="h-4 w-4" viewBox="0 0 24 24" fill="none" stroke="currentColor">
                            <path d="M12 5v14M5 12h14" strokeWidth="1.5" />
                        </svg>
                        Nueva configuración
                    </button>
                </div>
            </div>

            {/* Tabla */}
            <div className="mt-4">
                {loading ? (
                    <div className="flex items-center gap-2 text-sm text-gray-500">
                        <Spinner /> Cargando configuraciones…
                    </div>
                ) : error ? (
                    <div className="text-sm text-red-600">Error: {error}</div>
                ) : items.length === 0 ? (
                    <div className="rounded-2xl border p-6 text-sm text-gray-600">No hay configuraciones.</div>
                ) : (
                    <>
                        {/* Desktop table */}
                        <div className="hidden rounded-2xl border md:block">
                            <div className="max-h=[60vh] overflow-y-auto overscroll-contain" style={{ scrollbarGutter: "stable" }}>
                                <table className="w-full text-sm">
                                    <thead className="sticky top-0 z-10 bg-gray-50 text-left text-gray-600 shadow-sm">
                                    <tr>
                                        <th className="px-4 py-2">Nombre</th>
                                        <th className="px-4 py-2">Alcance</th>
                                        <th className="px-4 py-2">Bloque</th>
                                        <th className="px-4 py-2">Unidad</th>
                                        <th className="px-4 py-2">Monto base</th>
                                        <th className="px-4 py-2">Vence</th>
                                        <th className="px-4 py-2">Gracia</th>
                                        <th className="px-4 py-2">Mora %</th>
                                        <th className="px-4 py-2">Mora Bs</th>
                                        <th className="w-56 px-4 py-2 text-right">Acciones</th>
                                    </tr>
                                    </thead>
                                    <tbody>
                                    {items.map((c) => (
                                        <tr key={c.id} className="border-t">
                                            <td className="px-4 py-2 font-medium text-gray-900">{c.nombre}</td>
                                            <td className="px-4 py-2">{c.alcance}</td>
                                            <td className="px-4 py-2">{c.bloque ?? "—"}</td>
                                            <td className="px-4 py-2">{c.unidad ?? "—"}</td>
                                            <td className="px-4 py-2">Bs {c.monto_base}</td>
                                            <td className="px-4 py-2">día {c.dia_vencimiento}</td>
                                            <td className="px-4 py-2">{c.dias_gracia} d</td>
                                            <td className="px-4 py-2">{c.recargo_mora_pct}%</td>
                                            <td className="px-4 py-2">Bs {c.recargo_mora_fijo}</td>
                                            <td className="px-4 py-2">
                                                <div className="flex items-center justify-end gap-3">
                                                    <label className="inline-flex cursor-pointer items-center gap-2 text-xs">
                                                        <input
                                                            type="checkbox"
                                                            className="h-4 w-4"
                                                            checked={c.activo}
                                                            onChange={() => onToggleActive(c)}
                                                            title={c.activo ? "Desactivar" : "Activar"}
                                                        />
                                                        {c.activo ? "Activo" : "Inactivo"}
                                                    </label>
                                                    <button
                                                        className="inline-flex items-center gap-1.5 text-gray-700 hover:text-black hover:underline"
                                                        onClick={() => openEdit(c)}
                                                    >
                                                        <IconEdit className="h-4 w-4" />
                                                        Editar
                                                    </button>
                                                    <button
                                                        className="inline-flex items-center gap-1.5 text-red-600 hover:underline"
                                                        onClick={() => setConfirmId(c.id)}
                                                    >
                                                        <IconTrash className="h-4 w-4" />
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
                            {items.map((c) => (
                                <div key={c.id} className="rounded-2xl border p-3">
                                    <div className="flex items-start justify-between gap-3">
                                        <div>
                                            <div className="text-sm font-semibold text-gray-900">{c.nombre}</div>
                                            <div className="mt-1 grid grid-cols-2 gap-x-4 gap-y-1 text-xs text-gray-700">
                                                <span><b>Alcance:</b> {c.alcance}</span>
                                                <span><b>Bloque:</b> {c.bloque ?? "—"}</span>
                                                <span><b>Unidad:</b> {c.unidad ?? "—"}</span>
                                                <span><b>Monto:</b> Bs {c.monto_base}</span>
                                                <span><b>Vence:</b> día {c.dia_vencimiento}</span>
                                                <span><b>Gracia:</b> {c.dias_gracia} d</span>
                                                <span><b>Mora %:</b> {c.recargo_mora_pct}</span>
                                                <span><b>Mora Bs:</b> {c.recargo_mora_fijo}</span>
                                            </div>
                                        </div>
                                        <div className="flex flex-col items-end gap-1 text-xs">
                                            <label className="inline-flex cursor-pointer items-center gap-2">
                                                <input
                                                    type="checkbox"
                                                    className="h-4 w-4"
                                                    checked={c.activo}
                                                    onChange={() => onToggleActive(c)}
                                                />
                                                {c.activo ? "Activo" : "Inactivo"}
                                            </label>
                                            <button
                                                className="inline-flex items-center gap-1.5 text-gray-700 hover:text-black hover:underline"
                                                onClick={() => openEdit(c)}
                                            >
                                                <IconEdit className="h-4 w-4" />
                                                Editar
                                            </button>
                                            <button
                                                className="inline-flex items-center gap-1.5 text-red-600 hover:underline"
                                                onClick={() => setConfirmId(c.id)}
                                            >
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
                    <div className="w-full max-w-2xl rounded-2xl bg-white p-5 shadow-lg">
                        <div className="flex items-center justify-between">
                            <h3 className="text-lg font-semibold">
                                {editing.id ? "Editar configuración" : "Nueva configuración"}
                            </h3>
                            <button className="rounded-full p-1 text-gray-500 hover:bg-gray-100" onClick={resetForm} aria-label="Cerrar">
                                ✕
                            </button>
                        </div>

                        <form className="mt-3 grid grid-cols-1 gap-4 md:grid-cols-2" onSubmit={onSubmit}>
                            <div className="md:col-span-2">
                                <label className="text-sm text-gray-700">Nombre</label>
                                <input
                                    className="mt-1 w-full rounded-xl border px-3 py-2 text-sm outline-none focus:ring-2 focus:ring-black/10"
                                    value={editing.nombre}
                                    onChange={(e) => setEditing((s) => ({ ...s!, nombre: e.target.value }))}
                                    required
                                />
                            </div>

                            <div>
                                <label className="text-sm text-gray-700">Alcance</label>
                                <select
                                    className="mt-1 w-full rounded-xl border px-3 py-2 text-sm outline-none focus:ring-2 focus:ring-black/10"
                                    value={editing.alcance}
                                    onChange={(e) => {
                                        const a = e.target.value as Alcance;
                                        setEditing((s) => ({
                                            ...s!,
                                            alcance: a,
                                            bloque: a === "BLOQUE" ? s!.bloque : null,
                                            unidad: a === "UNIDAD" ? s!.unidad : null,
                                        }));
                                    }}
                                >
                                    <option value="GLOBAL">Global</option>
                                    <option value="BLOQUE">Por bloque</option>
                                    <option value="UNIDAD">Por unidad</option>
                                </select>
                            </div>

                            <div>
                                <label className="text-sm text-gray-700">Periodicidad</label>
                                <select
                                    className="mt-1 w-full rounded-xl border px-3 py-2 text-sm outline-none focus:ring-2 focus:ring-black/10"
                                    value={editing.periodicidad}
                                    onChange={(e) =>
                                        setEditing((s) => ({ ...s!, periodicidad: e.target.value as Periodicidad }))
                                    }
                                >
                                    <option value="MENSUAL">Mensual</option>
                                </select>
                            </div>

                            <div>
                                <label className="text-sm text-gray-700">Bloque (si alcance = BLOQUE)</label>
                                <select
                                    className="mt-1 w-full rounded-xl border px-3 py-2 text-sm outline-none focus:ring-2 focus:ring-black/10 disabled:opacity-60"
                                    value={editing.bloque ?? ""}
                                    onChange={(e) => setEditing((s) => ({ ...s!, bloque: e.target.value ? Number(e.target.value) : null }))}
                                    disabled={editing.alcance !== "BLOQUE" || loadingLookups}
                                >
                                    <option value="">—</option>
                                    {bloques.map((b) => (
                                        <option key={b.id} value={b.id}>{b.nombre}</option>
                                    ))}
                                </select>
                            </div>

                            <div>
                                <label className="text-sm text-gray-700">Unidad (si alcance = UNIDAD)</label>
                                <select
                                    className="mt-1 w-full rounded-xl border px-3 py-2 text-sm outline-none focus:ring-2 focus:ring-black/10 disabled:opacity-60"
                                    value={editing.unidad ?? ""}
                                    onChange={(e) => setEditing((s) => ({ ...s!, unidad: e.target.value ? Number(e.target.value) : null }))}
                                    disabled={editing.alcance !== "UNIDAD" || loadingLookups}
                                >
                                    <option value="">—</option>
                                    {unidades.map((u) => (
                                        <option key={u.id} value={u.id}>
                                            {u.piso_bloque_nombre ? `${u.piso_bloque_nombre} · ${u.numero}` : u.numero}
                                        </option>
                                    ))}
                                </select>
                            </div>

                            <div>
                                <label className="text-sm text-gray-700">Monto base (Bs)</label>
                                <input
                                    type="number"
                                    step="0.01"
                                    min="0"
                                    className="mt-1 w-full rounded-xl border px-3 py-2 text-sm"
                                    value={editing.monto_base}
                                    onChange={(e) => setEditing((s) => ({ ...s!, monto_base: e.target.value }))}
                                />
                            </div>

                            <div>
                                <label className="text-sm text-gray-700">Día de vencimiento (1–31)</label>
                                <input
                                    type="number"
                                    min={1}
                                    max={31}
                                    className="mt-1 w-full rounded-xl border px-3 py-2 text-sm"
                                    value={editing.dia_vencimiento}
                                    onChange={(e) => setEditing((s) => ({ ...s!, dia_vencimiento: Number(e.target.value) }))}
                                />
                            </div>

                            <div>
                                <label className="text-sm text-gray-700">Días de gracia</label>
                                <input
                                    type="number"
                                    min={0}
                                    className="mt-1 w-full rounded-xl border px-3 py-2 text-sm"
                                    value={editing.dias_gracia}
                                    onChange={(e) => setEditing((s) => ({ ...s!, dias_gracia: Number(e.target.value) }))}
                                />
                            </div>

                            <div>
                                <label className="text-sm text-gray-700">Recargo por mora (%)</label>
                                <input
                                    type="number"
                                    step="0.01"
                                    min="0"
                                    className="mt-1 w-full rounded-xl border px-3 py-2 text-sm"
                                    value={editing.recargo_mora_pct}
                                    onChange={(e) => setEditing((s) => ({ ...s!, recargo_mora_pct: e.target.value }))}
                                />
                            </div>

                            <div>
                                <label className="text-sm text-gray-700">Recargo por mora (Bs)</label>
                                <input
                                    type="number"
                                    step="0.01"
                                    min="0"
                                    className="mt-1 w-full rounded-xl border px-3 py-2 text-sm"
                                    value={editing.recargo_mora_fijo}
                                    onChange={(e) => setEditing((s) => ({ ...s!, recargo_mora_fijo: e.target.value }))}
                                />
                            </div>

                            <div className="flex items-center gap-2">
                                <input
                                    id="cfg-activo"
                                    type="checkbox"
                                    className="h-4 w-4"
                                    checked={editing.activo}
                                    onChange={(e) => setEditing((s) => ({ ...s!, activo: e.target.checked }))}
                                />
                                <label htmlFor="cfg-activo" className="text-sm text-gray-700">Activo</label>
                            </div>

                            <div className="mt-2 flex justify-end gap-2 md:col-span-2">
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
                            <h3 className="text-lg font-semibold">Eliminar configuración</h3>
                            <button className="rounded-full p-1 text-gray-500 hover:bg-gray-100" onClick={() => setConfirmId(null)} aria-label="Cerrar">
                                ✕
                            </button>
                        </div>
                        <p className="mt-2 text-sm text-gray-600">
                            ¿Seguro que deseas eliminar <b>{cfgToDelete?.nombre}</b>? Esta acción no se puede deshacer.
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

    // ======== Iconos ========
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
}
