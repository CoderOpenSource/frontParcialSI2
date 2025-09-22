// src/views/estructura/PisosView.tsx
import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { toast } from "sonner";
import {
    listPisos,
    createPiso,
    updatePiso,
    deletePiso,
    type Piso,
    listBloquesLite,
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

const Badge = ({ children }: { children: React.ReactNode }) => (
    <span className="inline-flex items-center rounded-full bg-gray-100 px-2 py-0.5 text-xs text-gray-700">
    {children}
  </span>
);

/* =============== Tipos de Form =============== */
type FormPiso = {
    id?: Piso["id"];
    bloque: number | string | "";
    nivel: number | "" ;
    nombre: string;
    uso?: string | null;
    descripcion?: string | null;
};

/* =============== Componente =============== */

export default function PisosView() {
    // filtros / paginación
    const [q, setQ] = useState("");
    const [ordering, setOrdering] = useState<string>("bloque,nivel");
    const qDebounced = useDebouncedValue(q, 300);

    const [bloqueFilter, setBloqueFilter] = useState<string | number | "">("");
    const [nivelFrom, setNivelFrom] = useState<string>("");
    const [nivelTo, setNivelTo] = useState<string>("");

    const [page, setPage] = useState(1);
    const [pageSize] = useState(10);
    const [total, setTotal] = useState(0);

    // datos
    const [items, setItems] = useState<Piso[]>([]);
    const [loading, setLoading] = useState(true);
    const [error, setError] = useState<string | null>(null);

    // crear/editar
    const [showForm, setShowForm] = useState(false);
    const [saving, setSaving] = useState(false);
    const [editing, setEditing] = useState<FormPiso | null>(null);

    // eliminar
    const [confirmId, setConfirmId] = useState<Piso["id"] | null>(null);
    const [deleting, setDeleting] = useState(false);

    // combos
    const [bloquesOptions, setBloquesOptions] = useState<Array<{ id: number | string; label: string }>>([]);
    const [bloquesLoading, setBloquesLoading] = useState(false);

    const totalPages = useMemo(() => Math.max(1, Math.ceil(total / pageSize)), [total, pageSize]);

    const reqSeqRef = useRef(0);

    const fetchList = useCallback(async () => {
        const mySeq = ++reqSeqRef.current;
        try {
            setLoading(true);
            const { items, total } = await listPisos({
                q: qDebounced,
                page,
                pageSize,
                ordering,
                ...(bloqueFilter ? { bloque: bloqueFilter } : {}),
                ...(nivelFrom !== "" ? { nivelFrom: Number(nivelFrom) } : {}),
                ...(nivelTo !== "" ? { nivelTo: Number(nivelTo) } : {}),
            });
            if (mySeq !== reqSeqRef.current) return;
            setItems(items ?? []);
            setTotal(Number(total ?? 0));
            setError(null);
        } catch (e: any) {
            if (mySeq !== reqSeqRef.current) return;
            const msg = e?.message || "Error cargando pisos";
            setError(msg);
            toast.error(msg);
        } finally {
            if (mySeq === reqSeqRef.current) setLoading(false);
        }
    }, [qDebounced, page, pageSize, ordering, bloqueFilter, nivelFrom, nivelTo]);

    useEffect(() => {
        fetchList();
    }, [fetchList]);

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

    useEffect(() => {
        fetchBloques();
    }, [fetchBloques]);

    // --------- Form: crear / editar ----------
    const resetFormState = () => {
        setShowForm(false);
        setEditing(null);
    };

    const openCreate = () => {
        resetFormState();
        setEditing({
            bloque: "",
            nivel: "",
            nombre: "",
            uso: "",
            descripcion: "",
        });
        setShowForm(true);
    };

    const openEdit = (p: Piso) => {
        resetFormState();
        setEditing({
            id: p.id,
            bloque: p.bloque ?? "",
            nivel: (p.nivel as number) ?? "",
            nombre: p.nombre ?? "",
            uso: p.uso ?? "",
            descripcion: p.descripcion ?? "",
        });
        setShowForm(true);
    };

    const onSubmit = async (e: React.FormEvent) => {
        e.preventDefault();
        if (!editing) return;

        if (!editing.bloque) {
            toast.error("Selecciona un bloque.");
            return;
        }
        if (editing.nivel === "" || Number.isNaN(Number(editing.nivel))) {
            toast.error("Ingresa un nivel válido.");
            return;
        }
        if (!editing.nombre?.trim()) {
            toast.error("El nombre es obligatorio.");
            return;
        }

        setSaving(true);
        try {
            if (editing.id) {
                const body: any = {
                    bloque: editing.bloque,
                    nivel: Number(editing.nivel),
                    nombre: editing.nombre,
                    uso: editing.uso ?? "",
                    descripcion: editing.descripcion ?? "",
                };
                const p = updatePiso(editing.id, body, { partial: true });
                toast.promise(p, {
                    loading: "Actualizando piso…",
                    success: "Piso actualizado",
                    error: (err) => err?.message || "Error al actualizar",
                });
                await p;
            } else {
                const body: any = {
                    bloque: editing.bloque,
                    nivel: Number(editing.nivel),
                    nombre: editing.nombre,
                    uso: editing.uso ?? "",
                    descripcion: editing.descripcion ?? "",
                };
                const p = createPiso(body);
                toast.promise(p, {
                    loading: "Creando piso…",
                    success: "Piso creado",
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

    // --------- Delete ----------
    const pisoToDelete = confirmId != null ? items.find((i) => i.id === confirmId) : null;

    const onDelete = async () => {
        if (!confirmId) return;
        const id = confirmId;
        setDeleting(true);
        try {
            const p = deletePiso(id);
            toast.promise(p, {
                loading: "Eliminando…",
                success: "Piso eliminado",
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

    /* =============== Render =============== */

    return (
        <div className="mt-6">
            {/* Toolbar & filtros */}
            <div className="flex flex-col gap-3 sm:flex-row sm:items-end sm:justify-between">
                <div className="grid w-full grid-cols-1 gap-2 sm:w-auto sm:grid-cols-2 md:grid-cols-4">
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
                            placeholder="Buscar por nombre, uso o descripción…"
                            className="w-full rounded-2xl border px-10 py-2 text-sm outline-none focus:ring-2 focus:ring-black/10"
                        />
                    </div>

                    {/* bloque */}
                    <select
                        value={bloqueFilter}
                        onChange={(e) => {
                            const v = e.target.value;
                            setBloqueFilter(v === "" ? "" : Number(v));
                            setPage(1);
                        }}
                        className="w-full rounded-2xl border px-3 py-2 text-sm outline-none focus:ring-2 focus:ring-black/10"
                        title="Filtrar por bloque"
                    >
                        <option value="">{bloquesLoading ? "Cargando bloques…" : "Todos los bloques"}</option>
                        {bloquesOptions.map((b) => (
                            <option key={b.id} value={String(b.id)}>{b.label}</option>
                        ))}
                    </select>

                    {/* Nivel From / To */}
                    <input
                        type="number"
                        inputMode="numeric"
                        placeholder="Nivel desde"
                        value={nivelFrom}
                        onChange={(e) => {
                            setNivelFrom(e.target.value);
                            setPage(1);
                        }}
                        className="w-full rounded-2xl border px-3 py-2 text-sm outline-none focus:ring-2 focus:ring-black/10"
                    />
                    <input
                        type="number"
                        inputMode="numeric"
                        placeholder="Nivel hasta"
                        value={nivelTo}
                        onChange={(e) => {
                            setNivelTo(e.target.value);
                            setPage(1);
                        }}
                        className="w-full rounded-2xl border px-3 py-2 text-sm outline-none focus:ring-2 focus:ring-black/10"
                    />
                </div>

                <div className="flex items-center gap-2">
                    <select
                        value={ordering}
                        onChange={(e) => {
                            setOrdering(e.target.value);
                            setPage(1);
                        }}
                        className="w-full rounded-2xl border px-3 py-2 text-sm outline-none focus:ring-2 focus:ring-black/10 sm:w-56"
                        title="Ordenar por"
                    >
                        <option value="bloque,nivel">Ordenar: Bloque, Nivel (asc)</option>
                        <option value="-nivel">Ordenar: Nivel (desc)</option>
                        <option value="nombre">Ordenar: Nombre (A→Z)</option>
                        <option value="-nombre">Ordenar: Nombre (Z→A)</option>
                        <option value="id">Ordenar: ID (asc)</option>
                        <option value="-id">Ordenar: ID (desc)</option>
                    </select>

                    <Badge>{total} pisos</Badge>
                    <button
                        onClick={openCreate}
                        className="inline-flex items-center gap-2 rounded-2xl border px-3 py-2 text-sm font-medium transition hover:bg-black hover:text-white"
                    >
                        <svg className="h-4 w-4" viewBox="0 0 24 24" fill="none" stroke="currentColor">
                            <path d="M12 5v14M5 12h14" strokeWidth="1.5" />
                        </svg>
                        Nuevo piso
                    </button>
                </div>
            </div>

            {/* Tabla / Cards */}
            <div className="mt-4">
                {loading ? (
                    <div className="flex items-center gap-2 text-sm text-gray-500">
                        <Spinner /> Cargando pisos…
                    </div>
                ) : error ? (
                    <div className="text-sm text-red-600">Error: {error}</div>
                ) : items.length === 0 ? (
                    <div className="rounded-2xl border p-6 text-sm text-gray-600">No hay pisos.</div>
                ) : (
                    <>
                        {/* Desktop table */}
                        <div className="hidden rounded-2xl border md:block">
                            <div className="max-h=[60vh] overflow-y-auto overscroll-contain" style={{ scrollbarGutter: "stable" }}>
                                <table className="w-full text-sm">
                                    <thead className="sticky top-0 z-10 bg-gray-50 text-left text-gray-600 shadow-sm">
                                    <tr>
                                        <th className="px-4 py-2">Bloque</th>
                                        <th className="px-4 py-2">Nivel</th>
                                        <th className="px-4 py-2">Nombre</th>
                                        <th className="px-4 py-2">Uso</th>
                                        <th className="px-4 py-2">Descripción</th>
                                        <th className="px-4 py-2">Unidades</th>
                                        <th className="w-48 px-4 py-2 text-right">Acciones</th>
                                    </tr>
                                    </thead>
                                    <tbody>
                                    {items.map((p) => (
                                        <tr key={p.id} className="border-t">
                                            <td className="px-4 py-2">{p.bloque_nombre ?? p.bloque}</td>
                                            <td className="px-4 py-2 font-medium text-gray-900">{p.nivel}</td>
                                            <td className="px-4 py-2">{p.nombre}</td>
                                            <td className="px-4 py-2">{p.uso || "—"}</td>
                                            <td className="px-4 py-2 text-gray-700">{p.descripcion || "—"}</td>
                                            <td className="px-4 py-2"><Badge>{p.unidades_count ?? 0} unidades</Badge></td>
                                            <td className="px-4 py-2">
                                                <div className="flex items-center justify-end gap-4">
                                                    <button
                                                        className="inline-flex items-center gap-1.5 text-gray-700 hover:text-black hover:underline"
                                                        onClick={() => openEdit(p)}
                                                    >
                                                        <IconEdit className="h-4 w-4" />
                                                        <span>Editar</span>
                                                    </button>
                                                    <button
                                                        className="inline-flex items-center gap-1.5 text-red-600 hover:underline"
                                                        onClick={() => setConfirmId(p.id)}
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
                            {items.map((p) => (
                                <div key={p.id} className="rounded-2xl border p-3">
                                    <div className="flex items-start justify-between gap-3">
                                        <div>
                                            <div className="text-sm font-semibold text-gray-900">
                                                {p.nombre} <span className="text-gray-500">· nivel {p.nivel}</span>
                                            </div>
                                            <div className="text-xs text-gray-600">
                                                {p.bloque_nombre ?? `Bloque ${p.bloque}`}
                                            </div>
                                            {p.uso && <div className="mt-0.5 text-xs text-gray-700">Uso: {p.uso}</div>}
                                            <div className="mt-1 text-xs text-gray-700 line-clamp-2">{p.descripcion || "—"}</div>
                                            <div className="mt-1 text-xs"><Badge>{p.unidades_count ?? 0} unidades</Badge></div>
                                        </div>
                                        <div className="flex flex-col items-end gap-1 text-xs">
                                            <button
                                                className="inline-flex items-center gap-1.5 text-gray-700 hover:text-black hover:underline"
                                                onClick={() => openEdit(p)}
                                            >
                                                <IconEdit className="h-4 w-4" />
                                                Editar
                                            </button>
                                            <button
                                                className="inline-flex items-center gap-1.5 text-red-600 hover:underline"
                                                onClick={() => setConfirmId(p.id)}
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
                    onKeyDown={(e) => e.key === "Escape" && resetFormState()}
                >
                    <div className="w-full max-w-md rounded-2xl bg-white p-5 shadow-lg">
                        <div className="flex items-center justify-between">
                            <h3 className="text-lg font-semibold">{editing.id ? "Editar piso" : "Nuevo piso"}</h3>
                            <button className="rounded-full p-1 text-gray-500 hover:bg-gray-100" onClick={resetFormState} aria-label="Cerrar">
                                ✕
                            </button>
                        </div>

                        <form className="mt-3 space-y-3" onSubmit={onSubmit}>
                            <div>
                                <label className="text-sm text-gray-700">Bloque</label>
                                <select
                                    className="mt-1 w-full rounded-xl border px-3 py-2 text-sm outline-none focus:ring-2 focus:ring-black/10"
                                    value={editing.bloque}
                                    onChange={(e) => setEditing((s) => ({ ...s!, bloque: e.target.value === "" ? "" : Number(e.target.value) }))}
                                    required
                                >
                                    <option value="">{bloquesLoading ? "Cargando bloques…" : "— Selecciona un bloque —"}</option>
                                    {bloquesOptions.map((b) => (
                                        <option key={b.id} value={String(b.id)}>{b.label}</option>
                                    ))}
                                </select>
                            </div>

                            <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
                                <div>
                                    <label className="text-sm text-gray-700">Nivel</label>
                                    <input
                                        type="number"
                                        className="mt-1 w-full rounded-xl border px-3 py-2 text-sm outline-none focus:ring-2 focus:ring-black/10"
                                        value={editing.nivel}
                                        onChange={(e) => setEditing((s) => ({ ...s!, nivel: e.target.value === "" ? "" : Number(e.target.value) }))}
                                        required
                                    />
                                    <p className="mt-1 text-xs text-gray-500">Ej: PB = 0, 1er piso = 1, subsuelo = -1.</p>
                                </div>
                                <div>
                                    <label className="text-sm text-gray-700">Nombre (etiqueta)</label>
                                    <input
                                        className="mt-1 w-full rounded-xl border px-3 py-2 text-sm outline-none focus:ring-2 focus:ring-black/10"
                                        value={editing.nombre}
                                        onChange={(e) => setEditing((s) => ({ ...s!, nombre: e.target.value }))}
                                        placeholder="PB, 1, SS, Ático…"
                                        required
                                    />
                                </div>
                            </div>

                            <div>
                                <label className="text-sm text-gray-700">Uso (opcional)</label>
                                <input
                                    className="mt-1 w-full rounded-xl border px-3 py-2 text-sm outline-none focus:ring-2 focus:ring-black/10"
                                    value={editing.uso ?? ""}
                                    onChange={(e) => setEditing((s) => ({ ...s!, uso: e.target.value }))}
                                    placeholder="Residencial, Comercial, Amenidades…"
                                />
                            </div>

                            <div>
                                <label className="text-sm text-gray-700">Descripción</label>
                                <textarea
                                    className="mt-1 w-full rounded-xl border px-3 py-2 text-sm outline-none focus:ring-2 focus:ring-black/10"
                                    rows={3}
                                    value={editing.descripcion ?? ""}
                                    onChange={(e) => setEditing((s) => ({ ...s!, descripcion: e.target.value }))}
                                />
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
                            <h3 className="text-lg font-semibold">Eliminar piso</h3>
                            <button className="rounded-full p-1 text-gray-500 hover:bg-gray-100" onClick={() => setConfirmId(null)} aria-label="Cerrar">
                                ✕
                            </button>
                        </div>
                        <p className="mt-2 text-sm text-gray-600">
                            ¿Seguro que deseas eliminar <b>{pisoToDelete?.nombre}</b> (nivel {pisoToDelete?.nivel})? Esta acción no se puede deshacer.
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
}
