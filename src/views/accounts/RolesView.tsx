// src/views/RolesView.tsx
import { useCallback, useEffect, useMemo, useRef, useState, type SVGProps } from "react";
import { toast } from "sonner";
import {
    listRoles,
    createRole,
    updateRole,
    deleteRole,
    type RoleGroup,
    type Permission,
    listPermissions,
} from "../../services/roles";

const Spinner = () => (
    <svg className="h-4 w-4 animate-spin" viewBox="0 0 24 24" fill="none">
<circle className="opacity-25" cx="12" cy="12" r="10" stroke="currentColor" strokeWidth="4" />
<path className="opacity-75" fill="currentColor" d="M4 12a8 8 0 0 1 8-8v4a4 4 0 0 0-4 4H4z" />
    </svg>
);

const Badge = ({
                   children,
                   variant = "muted",
               }: {
    children: React.ReactNode;
    variant?: "success" | "muted";
}) => {
    const cls = variant === "success" ? "bg-green-100 text-green-700" : "bg-gray-100 text-gray-700";
    return <span className={`inline-flex items-center rounded-full px-2 py-0.5 text-xs ${cls}`}>{children}</span>;
};

function useDebouncedValue<T>(value: T, delay = 350) {
    const [debounced, setDebounced] = useState(value);
    useEffect(() => {
        const id = setTimeout(() => setDebounced(value), delay);
        return () => clearTimeout(id);
    }, [value, delay]);
    return debounced;
}

type FormRole = {
    id?: number;
    name: string;
    permissions: number[]; // ids
};

export default function RolesView() {
    const [q, setQ] = useState("");
    const [page, setPage] = useState(1);
    const [pageSize] = useState(10);
    const [total, setTotal] = useState(0);
    const [items, setItems] = useState<RoleGroup[]>([]);
    const [loading, setLoading] = useState(true);
    const [error, setError] = useState<string | null>(null);
    const qDebounced = useDebouncedValue(q, 350);

    // Modal
    const [showForm, setShowForm] = useState(false);
    const [editing, setEditing] = useState<FormRole | null>(null);
    const [saving, setSaving] = useState(false);

    // Delete
    const [confirmId, setConfirmId] = useState<number | null>(null);
    const [deleting, setDeleting] = useState(false);

    // Permisos (para el modal)
    const [permLoading, setPermLoading] = useState(false);
    const [permSearch, setPermSearch] = useState("");
    const permSearchDeb = useDebouncedValue(permSearch, 250);
    const [permItems, setPermItems] = useState<Permission[]>([]);

    // Agrupados por app_label
    const groupedByApp = useMemo(() => {
        const map: Record<string, Permission[]> = {};
        for (const p of permItems) {
            if (!map[p.app_label]) map[p.app_label] = [];
            map[p.app_label].push(p);
        }
        for (const k of Object.keys(map)) {
            map[k].sort((a, b) => a.codename.localeCompare(b.codename));
        }
        return map;
    }, [permItems]);

    // Selección en el form
    const selectedSet = useMemo(() => new Set(editing?.permissions ?? []), [editing]);

    const replaceItem = useCallback((updated: RoleGroup) => {
        setItems((prev) => prev.map((u) => (u.id === updated.id ? { ...u, ...updated } : u)));
    }, []);
    const addItem = useCallback((created: RoleGroup) => {
        setItems((prev) => [created, ...prev]);
    }, []);
    const removeItem = useCallback((id: number) => {
        setItems((prev) => prev.filter((u) => u.id !== id));
    }, []);

    const totalPages = useMemo(() => Math.max(1, Math.ceil(total / pageSize)), [total, pageSize]);

    // ------- Data load -------
    const reqSeqRef = useRef(0);

    const fetchList = useCallback(async () => {
        const mySeq = ++reqSeqRef.current;
        try {
            setLoading(true);
            const { items, total } = await listRoles({ q: qDebounced, page });
            if (reqSeqRef.current !== mySeq) return;
            setItems(items ?? []);
            setTotal(Number(total ?? 0));
            setError(null);
        } catch (e: any) {
            if (reqSeqRef.current !== mySeq) return;
            const msg = e?.message || "Error cargando roles";
            setError(msg);
            toast.error(msg);
        } finally {
            if (reqSeqRef.current === mySeq) setLoading(false);
        }
    }, [qDebounced, page]);

    useEffect(() => {
        fetchList();
    }, [fetchList]);

    const openCreate = () => {
        setEditing({ name: "", permissions: [] });
        setShowForm(true);
    };

    const openEdit = (g: RoleGroup) => {
        setEditing({
            id: g.id,
            name: g.name,
            permissions: (g.permissions ?? g.permissions_detail?.map((p) => p.id) ?? []) as number[],
        });
        setShowForm(true);
    };

    const fetchPermissions = useCallback(async () => {
        try {
            setPermLoading(true);
            const { items } = await listPermissions({ q: permSearchDeb, page: 1, pageSize: 500 });
            setPermItems(items);
        } catch (e: any) {
            toast.error(e?.message || "No se pudieron cargar permisos");
        } finally {
            setPermLoading(false);
        }
    }, [permSearchDeb]);

    useEffect(() => {
        if (showForm) fetchPermissions();
    }, [showForm, fetchPermissions]);

    // ------- Submit -------
    const onSubmit = async (e: React.FormEvent) => {
        e.preventDefault();
        if (!editing) return;
        if (!editing.name.trim()) {
            toast.error("El nombre del rol es obligatorio.");
            return;
        }
        setSaving(true);
        try {
            if (editing.id) {
                const p = updateRole(editing.id, { name: editing.name.trim(), permissions: editing.permissions });
                toast.promise(p, {
                    loading: "Actualizando rol…",
                    success: "Rol actualizado",
                    error: (err) => err?.message || "Error al actualizar",
                });
                const updated = await p;
                replaceItem(updated);
            } else {
                const p = createRole({ name: editing.name.trim(), permissions: editing.permissions });
                toast.promise(p, {
                    loading: "Creando rol…",
                    success: "Rol creado",
                    error: (err) => err?.message || "Error al crear",
                });
                const created = await p;
                addItem(created);
                setTotal((t) => t + 1);
            }
            setShowForm(false);
            await fetchList();
        } finally {
            setSaving(false);
        }
    };

    // ------- Delete -------
    const roleToDelete = confirmId != null ? items.find((i) => i.id === confirmId) : null;
    const onDelete = async () => {
        if (!confirmId) return;
        const id = confirmId;
        setDeleting(true);
        try {
            const p = deleteRole(id);
            toast.promise(p, {
                loading: "Eliminando…",
                success: "Rol eliminado",
                error: (err) => err?.message || "Error al eliminar",
            });
            await p;
            removeItem(id);
            setTotal((t) => Math.max(0, t - 1));
            setConfirmId(null);
            await fetchList();
        } finally {
            setDeleting(false);
        }
    };

    // ------- Helpers de selección -------
    const isChecked = (pid: number) => selectedSet.has(pid);
    const togglePerm = (pid: number, checked: boolean) => {
        setEditing((s) => {
            if (!s) return s;
            const next = new Set(s.permissions ?? []);
            checked ? next.add(pid) : next.delete(pid);
            return { ...s, permissions: Array.from(next) };
        });
    };

    const appSelectionInfo = (app: string) => {
        const all = groupedByApp[app] ?? [];
        const selected = all.filter((p) => selectedSet.has(p.id)).length;
        return { allCount: all.length, selectedCount: selected, allSelected: selected === all.length && all.length > 0 };
    };

    const toggleAppAll = (app: string, check: boolean) => {
        const all = groupedByApp[app] ?? [];
        setEditing((s) => {
            if (!s) return s;
            const next = new Set(s.permissions ?? []);
            for (const p of all) {
                check ? next.add(p.id) : next.delete(p.id);
            }
            return { ...s, permissions: Array.from(next) };
        });
    };

    /* =========================
       Render
       ========================= */
    return (
        <div className="mt-6">
            {/* Toolbar */}
            <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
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
    placeholder="Buscar rol por nombre…"
    className="w-full rounded-2xl border px-10 py-2 text-sm outline-none focus:ring-2 focus:ring-black/10"
        />
        </div>

        <div className="flex items-center gap-2">
        <Badge>{total} roles</Badge>
    <button
    onClick={openCreate}
    className="inline-flex items-center gap-2 rounded-2xl border px-3 py-2 text-sm font-medium transition hover:bg-black hover:text-white"
    >
    <svg className="h-4 w-4" viewBox="0 0 24 24" fill="none" stroke="currentColor">
    <path d="M12 5v14M5 12h14" strokeWidth="1.5" />
        </svg>
    Nuevo rol
    </button>
    </div>
    </div>

    {/* Tabla */}
    <div className="mt-4">
        {loading ? (
                <div className="flex items-center gap-2 text-sm text-gray-500">
                    <Spinner /> Cargando roles…
          </div>
) : error ? (
        <div className="text-sm text-red-600">Error: {error}</div>
) : items.length === 0 ? (
        <div className="rounded-2xl border p-6 text-sm text-gray-600">No hay roles.</div>
) : (
        <>
            {/* Desktop table */}
        <div className="hidden rounded-2xl border md:block">
    <div className="max-h=[60vh] overflow-y-auto overscroll-contain" style={{ scrollbarGutter: "stable" }}>
    <table className="w-full text-sm">
    <thead className="sticky top-0 z-10 bg-gray-50 text-left text-gray-600 shadow-sm">
    <tr>
        <th className="px-4 py-2">Nombre</th>
        <th className="px-4 py-2">Permisos</th>
        <th className="w-44 px-4 py-2 text-right">Acciones</th>
        </tr>
        </thead>
        <tbody>
        {items.map((g) => {
                const perms = g.permissions_detail ?? [];
                const count = perms.length || (g.permissions?.length ?? 0);
                const preview = perms.slice(0, 3).map((p) => p.codename).join(", ");
                const rest = Math.max(0, count - 3);
                return (
                    <tr key={g.id} className="border-t">
                <td className="px-4 py-2 font-medium text-gray-900">{g.name}</td>
                    <td className="px-4 py-2">
                <Badge variant="muted">{count} permisos</Badge>
                {count > 0 && (
                    <span className="ml-2 text-xs text-gray-600">
                        {preview}
                    {rest > 0 ? `, +${rest}` : ""}
                    </span>
                )}
                </td>
                <td className="px-4 py-2">
                <div className="flex items-center justify-end gap-4">
                <button
                    className="inline-flex items-center gap-1.5 text-gray-700 hover:text-black hover:underline"
                onClick={() => openEdit(g)}
            >
                <IconEdit className="h-4 w-4 text-gray-500" />
                    <span>Editar</span>
                    </button>
                    <button
                className="inline-flex items-center gap-1.5 text-red-600 hover:underline"
                onClick={() => setConfirmId(g.id)}
            >
                <IconTrash className="h-4 w-4" />
                    <span>Eliminar</span>
                    </button>
                    </div>
                    </td>
                    </tr>
            );
            })}
        </tbody>
        </table>
        </div>
        </div>

    {/* Mobile cards */}
    <div className="grid gap-2 md:hidden">
        {items.map((g) => {
                    const perms = g.permissions_detail ?? [];
                    const count = perms.length || (g.permissions?.length ?? 0);
                    const preview = perms.slice(0, 3).map((p) => p.codename).join(", ");
                    const rest = Math.max(0, count - 3);
                    return (
                        <div key={g.id} className="rounded-2xl border p-3">
                    <dl className="grid grid-cols-3 gap-x-3 gap-y-1">
                    <dt className="col-span-1 text-[10px] uppercase tracking-wide text-gray-500">Nombre</dt>
                        <dd className="col-span-2 truncate text-sm font-medium text-gray-900">{g.name}</dd>
                        <dt className="col-span-1 text-[10px] uppercase tracking-wide text-gray-500">Permisos</dt>
                        <dd className="col-span-2 text-xs text-gray-700">
                        <Badge>{count} permisos</Badge>
                    {count > 0 && <span className="ml-2 text-xs text-gray-600">{preview}{rest > 0 ? `, +${rest}` : ""}</span>}
                    </dd>
                    </dl>
                    <div className="mt-3 flex justify-end gap-4 text-xs">
                    <button
                        className="inline-flex items-center gap-1.5 text-gray-700 hover:text-black hover:underline"
                        onClick={() => openEdit(g)}
                    >
                        <IconEdit className="h-4 w-4" />
                            <span>Editar</span>
                            </button>
                            <button
                        className="inline-flex items-center gap-1.5 text-red-600 hover:underline"
                        onClick={() => setConfirmId(g.id!)}
                    >
                        <IconTrash className="h-4 w-4" />
                            <span>Eliminar</span>
                            </button>
                            </div>
                            </div>
                    );
                    })}
                </div>
                </>
)}
    </div>

    {/* Paginación simple */}
    <div className="mt-4 flex items-center justify-end gap-2">
    <button
        className="rounded-xl border px-3 py-1.5 text-sm disabled:opacity-50"
    disabled={page <= 1}
    onClick={() => setPage((p) => Math.max(1, p - 1))}
>
← Anterior
    </button>
    <span className="text-sm text-gray-600">
        Página {page} de {totalPages}
    </span>
    <button
    className="rounded-xl border px-3 py-1.5 text-sm disabled:opacity-50"
    disabled={page >= totalPages}
    onClick={() => setPage((p) => Math.min(totalPages, p + 1))}
>
    Siguiente →
        </button>
        </div>

    {/* Modal Crear/Editar */}
    {showForm && editing && (
        <div
            className="fixed inset-0 z-50 grid place-items-center bg-black/40 p-4"
        role="dialog"
        aria-modal="true"
        onKeyDown={(e) => e.key === "Escape" && setShowForm(false)}
    >
        <div className="w-full max-w-3xl rounded-2xl bg-white p-5 shadow-lg">
        <div className="flex items-center justify-between">
        <h3 className="text-lg font-semibold">{editing.id ? "Editar rol" : "Nuevo rol"}</h3>
            <button className="rounded-full p-1 text-gray-500 hover:bg-gray-100" onClick={() => setShowForm(false)} aria-label="Cerrar">
                ✕
              </button>
              </div>

              <form className="mt-3 space-y-4" onSubmit={onSubmit}>
    <div>
        <label className="text-sm text-gray-700">Nombre del rol</label>
    <input
        className="mt-1 w-full rounded-xl border px-3 py-2 text-sm outline-none focus:ring-2 focus:ring-black/10"
        value={editing.name}
        onChange={(e) => setEditing((s) => ({ ...s!, name: e.target.value }))}
        required
        />
        </div>

        <div>
        <div className="flex items-center justify-between gap-2">
        <label className="text-sm text-gray-700">Permisos</label>
            <div className="relative w-64">
    <input
        className="w-full rounded-xl border px-3 py-2 text-xs outline-none focus:ring-2 focus:ring-black/10"
        placeholder="Filtrar permisos (por nombre/codename/app)…"
        value={permSearch}
        onChange={(e) => setPermSearch(e.target.value)}
        />
        {permLoading && (
            <div className="absolute right-2 top-1/2 -translate-y-1/2">
                <Spinner />
                </div>
        )}
        </div>
        </div>

        {/* Lista agrupada por app */}
        <div className="mt-2 max-h-[50vh] overflow-y-auto rounded-xl border p-3">
            {Object.keys(groupedByApp).length === 0 ? (
                    <div className="text-xs text-gray-500">{permLoading ? "Cargando permisos…" : "Sin resultados"}</div>
                ) : (
                    <div className="space-y-3">
                        {Object.entries(groupedByApp).map(([app, perms]) => {
                                const { allCount, selectedCount } = appSelectionInfo(app);
                                return (
                                    <div key={app} className="rounded-lg border p-3">
                                <div className="flex items-center justify-between">
                                <div className="flex items-center gap-2">
                                <strong className="text-sm">{app}</strong>
                                    <Badge variant="muted">
                                    {selectedCount}/{allCount}
                                </Badge>
                                </div>
                                <div className="flex items-center gap-2 text-xs">
                                <button
                                    type="button"
                                className="rounded-lg border px-2 py-1 hover:bg-gray-50"
                                onClick={() => toggleAppAll(app, true)}
                            >
                                Seleccionar todo
                                </button>
                                <button
                                type="button"
                                className="rounded-lg border px-2 py-1 hover:bg-gray-50"
                                onClick={() => toggleAppAll(app, false)}
                            >
                                Quitar todo
                                </button>
                                </div>
                                </div>

                                <div className="mt-2 grid grid-cols-1 gap-1 sm:grid-cols-2 md:grid-cols-3">
                                    {perms.map((p) => (
                                            <label key={p.id} className="flex items-center gap-2 rounded-md px-2 py-1 text-xs hover:bg-gray-50">
                                        <input
                                            type="checkbox"
                                        className="h-4 w-4"
                                        checked={isChecked(p.id)}
                                onChange={(e) => togglePerm(p.id, e.target.checked)}
                                />
                                <span className="truncate">
                                <span className="font-medium">{p.codename}</span>
                                    <span className="text-gray-500"> — {p.name}</span>
                                </span>
                                </label>
                            ))}
                                </div>
                                </div>
                            );
                            })}
                        </div>
                )}
            </div>
            </div>

            <div className="mt-2 flex justify-end gap-2">
    <button type="button" className="rounded-xl border px-3 py-2 text-sm" onClick={() => setShowForm(false)}>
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
        <h3 className="text-lg font-semibold">Eliminar rol</h3>
    <button className="rounded-full p-1 text-gray-500 hover:bg-gray-100" onClick={() => setConfirmId(null)} aria-label="Cerrar">
                ✕
              </button>
              </div>
              <p className="mt-2 text-sm text-gray-600">
              ¿Seguro que deseas eliminar <b>{roleToDelete?.name}</b>? Esta acción no se puede deshacer.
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

    /* =========================
       Iconos
       ========================= */
    function IconEdit(props: SVGProps<SVGSVGElement>) {
        return (
            <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" {...props}>
        <path strokeWidth="1.5" strokeLinecap="round" strokeLinejoin="round" d="M16.862 3.487a2.121 2.121 0 1 1 3 3L8.5 17.85 4 19l1.15-4.5L16.862 3.487z" />
            </svg>
    );
    }
    function IconTrash(props: SVGProps<SVGSVGElement>) {
        return (
            <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" {...props}>
        <path strokeWidth="1.5" strokeLinecap="round" strokeLinejoin="round" d="M6 7h12M9 7V5a1 1 0 0 1 1-1h4a1 1 0 0 1 1 1v2m-7 0v10a2 2 0 0 0 2 2h2a2 2 0 0 0 2-2V7" />
            </svg>
    );
    }
}
