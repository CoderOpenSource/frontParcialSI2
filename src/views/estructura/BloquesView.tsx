// src/views/estructura/BloquesView.tsx
import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { toast } from "sonner";
import {
    listBloques,
    createBloque,
    updateBloque,
    deleteBloque,
    type Bloque,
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
type FormBloque = {
    id?: Bloque["id"];
    nombre: string;
    descripcion?: string | null;
    // portada
    cover?: File | null;
};

/* =============== Componente =============== */

export default function BloquesView() {
    // filtros / paginación
    const [q, setQ] = useState("");
    const [ordering, setOrdering] = useState<string>("nombre");
    const qDebounced = useDebouncedValue(q, 300);

    const [page, setPage] = useState(1);
    const [pageSize] = useState(10);
    const [total, setTotal] = useState(0);

    // datos
    const [items, setItems] = useState<Bloque[]>([]);
    const [loading, setLoading] = useState(true);
    const [error, setError] = useState<string | null>(null);

    // crear/editar
    const [showForm, setShowForm] = useState(false);
    const [saving, setSaving] = useState(false);
    const [editing, setEditing] = useState<FormBloque | null>(null);
    const [removeCover, setRemoveCover] = useState(false);
    const [coverPreview, setCoverPreview] = useState<string | null>(null);

    // eliminar
    const [confirmId, setConfirmId] = useState<Bloque["id"] | null>(null);
    const [deleting, setDeleting] = useState(false);

    // 👁️ ver detalle + visor imagen
    const [viewBloque, setViewBloque] = useState<Bloque | null>(null);
    const [imageModalUrl, setImageModalUrl] = useState<string | null>(null);

    const totalPages = useMemo(() => Math.max(1, Math.ceil(total / pageSize)), [total, pageSize]);

    const reqSeqRef = useRef(0);

    const fetchList = useCallback(async () => {
        const mySeq = ++reqSeqRef.current;
        try {
            setLoading(true);
            const { items, total } = await listBloques({
                q: qDebounced,
                page,
                pageSize,
                ordering,
            });
            if (mySeq !== reqSeqRef.current) return;
            setItems(items ?? []);
            setTotal(Number(total ?? 0));
            setError(null);
        } catch (e: any) {
            if (mySeq !== reqSeqRef.current) return;
            const msg = e?.message || "Error cargando bloques";
            setError(msg);
            toast.error(msg);
        } finally {
            if (mySeq === reqSeqRef.current) setLoading(false);
        }
    }, [qDebounced, page, pageSize, ordering]);

    useEffect(() => {
        fetchList();
    }, [fetchList]);

    // --------- Form: crear / editar ----------
    const resetFormState = () => {
        setShowForm(false);
        setEditing(null);
        setRemoveCover(false);
        if (coverPreview) URL.revokeObjectURL(coverPreview);
        setCoverPreview(null);
    };

    const openCreate = () => {
        resetFormState();
        setEditing({ nombre: "", descripcion: "", cover: null });
        setShowForm(true);
    };

    const openEdit = (b: Bloque) => {
        resetFormState();
        setEditing({ id: b.id, nombre: b.nombre, descripcion: b.descripcion ?? "" });
        // preview desde URL actual
        setCoverPreview(b.cover ?? null);
        setShowForm(true);
    };

    const openView = (b: Bloque) => setViewBloque(b);

    const onChangeCover = (file: File | null) => {
        setEditing((s) => ({ ...s!, cover: file }));
        setRemoveCover(false);
        if (coverPreview) URL.revokeObjectURL(coverPreview);
        setCoverPreview(file ? URL.createObjectURL(file) : null);
    };

    const onSubmit = async (e: React.FormEvent) => {
        e.preventDefault();
        if (!editing) return;
        if (!editing.nombre?.trim()) {
            toast.error("El nombre es obligatorio.");
            return;
        }
        setSaving(true);
        try {
            if (editing.id) {
                // UPDATE
                const body: any = {
                    nombre: editing.nombre,
                    descripcion: editing.descripcion ?? "",
                };
                if (editing.cover) {
                    body.cover = editing.cover; // multipart
                } else if (removeCover) {
                    body.cover = null; // JSON -> borra portada
                }
                const p = updateBloque(editing.id, body, { partial: true });
                toast.promise(p, {
                    loading: "Actualizando bloque…",
                    success: "Bloque actualizado",
                    error: (err) => err?.message || "Error al actualizar",
                });
                await p;
            } else {
                // CREATE
                const body: any = {
                    nombre: editing.nombre,
                    descripcion: editing.descripcion ?? "",
                };
                if (editing.cover) body.cover = editing.cover;
                const p = createBloque(body);
                toast.promise(p, {
                    loading: "Creando bloque…",
                    success: "Bloque creado",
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
    const bloqueToDelete = confirmId != null ? items.find((i) => i.id === confirmId) : null;

    const onDelete = async () => {
        if (!confirmId) return;
        const id = confirmId;
        setDeleting(true);
        try {
            const p = deleteBloque(id);
            toast.promise(p, {
                loading: "Eliminando…",
                success: "Bloque eliminado",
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

    // --------- Visor de imagen ----------
    const openImage = (url?: string | null) => {
        if (!url) return;
        setImageModalUrl(url);
    };
    const closeImage = () => setImageModalUrl(null);

    /* =============== Render =============== */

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
                            placeholder="Buscar por nombre o descripción…"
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
                        className="w-full rounded-2xl border px-3 py-2 text-sm outline-none focus:ring-2 focus:ring-black/10 sm:w-56"
                        title="Ordenar por"
                    >
                        <option value="nombre">Ordenar: Nombre (A→Z)</option>
                        <option value="-nombre">Ordenar: Nombre (Z→A)</option>
                        <option value="id">Ordenar: ID (asc)</option>
                        <option value="-id">Ordenar: ID (desc)</option>
                    </select>
                </div>

                <div className="flex items-center gap-2">
                    <Badge>{total} bloques</Badge>
                    <button
                        onClick={openCreate}
                        className="inline-flex items-center gap-2 rounded-2xl border px-3 py-2 text-sm font-medium transition hover:bg-black hover:text-white"
                    >
                        <svg className="h-4 w-4" viewBox="0 0 24 24" fill="none" stroke="currentColor">
                            <path d="M12 5v14M5 12h14" strokeWidth="1.5" />
                        </svg>
                        Nuevo bloque
                    </button>
                </div>
            </div>

            {/* Tabla */}
            <div className="mt-4">
                {loading ? (
                    <div className="flex items-center gap-2 text-sm text-gray-500">
                        <Spinner /> Cargando bloques…
                    </div>
                ) : error ? (
                    <div className="text-sm text-red-600">Error: {error}</div>
                ) : items.length === 0 ? (
                    <div className="rounded-2xl border p-6 text-sm text-gray-600">No hay bloques.</div>
                ) : (
                    <>
                        {/* Desktop table */}
                        <div className="hidden rounded-2xl border md:block">
                            <div className="max-h=[60vh] overflow-y-auto overscroll-contain" style={{ scrollbarGutter: "stable" }}>
                                <table className="w-full text-sm">
                                    <thead className="sticky top-0 z-10 bg-gray-50 text-left text-gray-600 shadow-sm">
                                    <tr>
                                        <th className="px-4 py-2">Portada</th>
                                        <th className="px-4 py-2">Nombre</th>
                                        <th className="px-4 py-2">Descripción</th>
                                        <th className="px-4 py-2">Pisos</th>
                                        <th className="w-56 px-4 py-2 text-right">Acciones</th>
                                    </tr>
                                    </thead>
                                    <tbody>
                                    {items.map((b) => (
                                        <tr key={b.id} className="border-t">
                                            <td className="px-4 py-2">
                                                <button
                                                    type="button"
                                                    className="group block h-12 w-20 overflow-hidden rounded border bg-gray-50 focus:outline-none focus:ring-2 focus:ring-black/10"
                                                    onClick={() => openImage(b.cover)}
                                                    title={b.cover ? "Ver portada" : "Sin imagen"}
                                                >
                                                    {b.cover ? (
                                                        <img
                                                            src={b.cover}
                                                            alt={`${b.nombre} portada`}
                                                            className="h-full w-full object-cover transition group-hover:scale-[1.03]"
                                                        />
                                                    ) : (
                                                        <div className="flex h-full w-full items-center justify-center text-[10px] text-gray-400">
                                                            Sin imagen
                                                        </div>
                                                    )}
                                                </button>
                                            </td>
                                            <td className="px-4 py-2 font-medium text-gray-900">{b.nombre}</td>
                                            <td className="px-4 py-2 text-gray-700">{b.descripcion || "—"}</td>
                                            <td className="px-4 py-2">
                                                <Badge>{b.pisos_count ?? 0} pisos</Badge>
                                            </td>
                                            <td className="px-4 py-2">
                                                <div className="flex items-center justify-end gap-4">
                                                    <button
                                                        className="inline-flex items-center gap-1.5 text-gray-700 hover:text-black hover:underline"
                                                        onClick={() => openView(b)}
                                                        title="Ver detalle"
                                                    >
                                                        <IconEye className="h-4 w-4" />
                                                        <span>Ver</span>
                                                    </button>
                                                    <button
                                                        className="inline-flex items-center gap-1.5 text-gray-700 hover:text-black hover:underline"
                                                        onClick={() => openEdit(b)}
                                                    >
                                                        <IconEdit className="h-4 w-4" />
                                                        <span>Editar</span>
                                                    </button>
                                                    <button
                                                        className="inline-flex items-center gap-1.5 text-red-600 hover:underline"
                                                        onClick={() => setConfirmId(b.id)}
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
                            {items.map((b) => (
                                <div key={b.id} className="rounded-2xl border p-3">
                                    <button
                                        type="button"
                                        className="mb-2 block h-28 w-full overflow-hidden rounded-xl border bg-gray-50 focus:outline-none focus:ring-2 focus:ring-black/10"
                                        onClick={() => openImage(b.cover)}
                                        title={b.cover ? "Ver portada" : "Sin imagen"}
                                    >
                                        {b.cover ? (
                                            <img src={b.cover} alt={`${b.nombre} portada`} className="h-full w-full object-cover" />
                                        ) : (
                                            <div className="flex h-full w-full items-center justify-center text-[10px] text-gray-400">
                                                Sin imagen
                                            </div>
                                        )}
                                    </button>

                                    <div className="flex items-start justify-between gap-3">
                                        <div>
                                            <div className="text-sm font-semibold text-gray-900">{b.nombre}</div>
                                            <div className="text-xs text-gray-600 line-clamp-2">{b.descripcion || "—"}</div>
                                            <div className="mt-1 text-xs">
                                                <Badge>{b.pisos_count ?? 0} pisos</Badge>
                                            </div>
                                        </div>
                                        <div className="flex flex-col items-end gap-1 text-xs">
                                            <button
                                                className="inline-flex items-center gap-1.5 text-gray-700 hover:text-black hover:underline"
                                                onClick={() => openView(b)}
                                                title="Ver detalle"
                                            >
                                                <IconEye className="h-4 w-4" />
                                                Ver
                                            </button>
                                            <button
                                                className="inline-flex items-center gap-1.5 text-gray-700 hover:text-black hover:underline"
                                                onClick={() => openEdit(b)}
                                            >
                                                <IconEdit className="h-4 w-4" />
                                                Editar
                                            </button>
                                            <button
                                                className="inline-flex items-center gap-1.5 text-red-600 hover:underline"
                                                onClick={() => setConfirmId(b.id)}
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
                            <h3 className="text-lg font-semibold">{editing.id ? "Editar bloque" : "Nuevo bloque"}</h3>
                            <button className="rounded-full p-1 text-gray-500 hover:bg-gray-100" onClick={resetFormState} aria-label="Cerrar">
                                ✕
                            </button>
                        </div>

                        <form className="mt-3 space-y-3" onSubmit={onSubmit}>
                            <div>
                                <label className="text-sm text-gray-700">Nombre</label>
                                <input
                                    className="mt-1 w-full rounded-xl border px-3 py-2 text-sm outline-none focus:ring-2 focus:ring-black/10"
                                    value={editing.nombre}
                                    onChange={(e) => setEditing((s) => ({ ...s!, nombre: e.target.value }))}
                                    required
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
                                                    onChange={(e) => {
                                                        setRemoveCover(e.target.checked);
                                                        if (e.target.checked) onChangeCover(null);
                                                    }}
                                                    disabled={!editing.id && !editing.cover}
                                                    title="Quitar portada"
                                                />
                                                Quitar portada
                                            </label>
                                            {editing.cover && (
                                                <button
                                                    type="button"
                                                    className="rounded-xl border px-2 py-1 text-xs"
                                                    onClick={() => onChangeCover(null)}
                                                >
                                                    Limpiar selección
                                                </button>
                                            )}
                                        </div>
                                        <p className="mt-1 text-xs text-gray-500">
                                            JPG/PNG. Si marcas “Quitar portada”, se eliminará.
                                        </p>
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
            {viewBloque && (
                <div
                    className="fixed inset-0 z-50 grid place-items-center bg-black/40 p-4"
                    role="dialog"
                    aria-modal="true"
                    onKeyDown={(e) => e.key === "Escape" && setViewBloque(null)}
                >
                    <div className="w-full max-w-lg rounded-2xl bg-white p-5 shadow-lg">
                        <div className="flex items-center justify-between">
                            <h3 className="text-lg font-semibold">Detalle del bloque</h3>
                            <button className="rounded-full p-1 text-gray-500 hover:bg-gray-100" onClick={() => setViewBloque(null)} aria-label="Cerrar">
                                ✕
                            </button>
                        </div>

                        <div className="mt-3 grid gap-3">
                            <button
                                type="button"
                                className="h-40 w-full overflow-hidden rounded-xl border bg-gray-50 focus:outline-none focus:ring-2 focus:ring-black/10"
                                onClick={() => openImage(viewBloque.cover ?? undefined)}
                                title={viewBloque.cover ? "Ver portada" : "Sin imagen"}
                            >
                                {viewBloque.cover ? (
                                    <img src={viewBloque.cover} alt={`${viewBloque.nombre} portada`} className="h-full w-full object-cover" />
                                ) : (
                                    <div className="flex h-full w-full items-center justify-center text-sm text-gray-400">
                                        Sin imagen
                                    </div>
                                )}
                            </button>

                            <dl className="space-y-2 text-sm">
                                <div className="grid grid-cols-3 gap-2">
                                    <dt className="text-gray-500">Nombre</dt>
                                    <dd className="col-span-2 font-medium text-gray-900">{viewBloque.nombre}</dd>
                                </div>
                                <div className="grid grid-cols-3 gap-2">
                                    <dt className="text-gray-500">Descripción</dt>
                                    <dd className="col-span-2 text-gray-800">{viewBloque.descripcion || "—"}</dd>
                                </div>
                                <div className="grid grid-cols-3 gap-2">
                                    <dt className="text-gray-500">Pisos</dt>
                                    <dd className="col-span-2"><Badge>{viewBloque.pisos_count ?? 0} pisos</Badge></dd>
                                </div>
                            </dl>

                            <div className="mt-2 flex justify-end">
                                <button className="rounded-xl border px-3 py-2 text-sm" onClick={() => setViewBloque(null)}>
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
                            <h3 className="text-lg font-semibold">Eliminar bloque</h3>
                            <button className="rounded-full p-1 text-gray-500 hover:bg-gray-100" onClick={() => setConfirmId(null)} aria-label="Cerrar">
                                ✕
                            </button>
                        </div>
                        <p className="mt-2 text-sm text-gray-600">
                            ¿Seguro que deseas eliminar <b>{bloqueToDelete?.nombre}</b>? Esta acción no se puede deshacer.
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
