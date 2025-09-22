import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { toast } from "sonner";
import {
    listUsuarioUnidades,
    createUsuarioUnidad,
    updateUsuarioUnidad,
    deleteUsuarioUnidad,
    type UsuarioUnidad,
    type RolEnUnidad,
    type EstadoAsignacion,
    ROL_EN_UNIDAD_LABEL,
    ESTADO_ASIG_LABEL,
    setAsignacionPrincipal,
    darDeBajaAsignacion,
} from "../../services/usuarioUnidad";
import { listUnidadesLite } from "../../services/estructura";
import { listUsers, type User } from "../../services/users";

/* ================= Helpers ================= */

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

const Badge = ({
                   children,
                   variant = "muted",
               }: {
    children: React.ReactNode;
    variant?: "muted" | "success" | "warning" | "danger";
}) => {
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

const estadoVariant = (e?: EstadoAsignacion) => (e === "ACT" ? "success" : e === "INA" ? "danger" : "muted");

/* =============== Tipos de Form =============== */
type FormAsignacion = {
    id?: UsuarioUnidad["id"];
    user: number | string | "";
    unidad: number | string | "";
    rol_en_unidad: RolEnUnidad;
    estado: EstadoAsignacion;
    fecha_inicio?: string | "";
    fecha_fin?: string | "";
    es_principal: boolean;
    observacion?: string;
};

/* =============== Componente =============== */

export default function UsuarioUnidadView() {
    // filtros / paginación
    const [q, setQ] = useState("");
    const qDebounced = useDebouncedValue(q, 300);

    const [userFilter, setUserFilter] = useState<number | string | "">("");
    const [unidadFilter, setUnidadFilter] = useState<number | string | "">("");
    const [rolFilter, setRolFilter] = useState<RolEnUnidad | "">("");
    const [estadoFilter, setEstadoFilter] = useState<EstadoAsignacion | "">("");
    const [principalFilter, setPrincipalFilter] = useState<"" | "true" | "false">("");

    const [ordering, setOrdering] = useState<string>("-created_at");

    const [page, setPage] = useState(1);
    const [pageSize] = useState(10);
    const [total, setTotal] = useState(0);

    // datos
    const [items, setItems] = useState<UsuarioUnidad[]>([]);
    const [loading, setLoading] = useState(true);
    const [error, setError] = useState<string | null>(null);

    // crear/editar
    const [showForm, setShowForm] = useState(false);
    const [saving, setSaving] = useState(false);
    const [editing, setEditing] = useState<FormAsignacion | null>(null);

    // eliminar
    const [confirmId, setConfirmId] = useState<UsuarioUnidad["id"] | null>(null);
    const [deleting, setDeleting] = useState(false);

    // detalle
    const [viewItem, setViewItem] = useState<UsuarioUnidad | null>(null);

    // combos
    const [userOptions, setUserOptions] = useState<Array<{ id: number | string; label: string }>>([]);
    const [usersLoading, setUsersLoading] = useState(false);
    const [unidadOptions, setUnidadOptions] = useState<Array<{ id: number | string; label: string }>>([]);
    const [unidadesLoading, setUnidadesLoading] = useState(false);

    const reqSeqRef = useRef(0);
    const totalPages = useMemo(() => Math.max(1, Math.ceil(total / pageSize)), [total, pageSize]);

    /* ---------- fetch lista ---------- */
    const fetchList = useCallback(async () => {
        const mySeq = ++reqSeqRef.current;
        try {
            setLoading(true);
            const { items, total } = await listUsuarioUnidades({
                q: qDebounced,
                page,
                pageSize,
                ordering,
                ...(userFilter ? { user: userFilter } : {}),
                ...(unidadFilter ? { unidad: unidadFilter } : {}),
                ...(rolFilter ? { rol_en_unidad: rolFilter } : {}),
                ...(estadoFilter ? { estado: estadoFilter } : {}),
                ...(principalFilter ? { es_principal: principalFilter === "true" } : {}),
            });
            if (mySeq !== reqSeqRef.current) return;
            setItems(items ?? []);
            setTotal(Number(total ?? 0));
            setError(null);
        } catch (e: any) {
            if (mySeq !== reqSeqRef.current) return;
            const msg = e?.message || "Error cargando asignaciones";
            setError(msg);
            toast.error(msg);
        } finally {
            if (mySeq === reqSeqRef.current) setLoading(false);
        }
    }, [qDebounced, page, pageSize, ordering, userFilter, unidadFilter, rolFilter, estadoFilter, principalFilter]);

    useEffect(() => {
        fetchList();
    }, [fetchList]);

    /* ---------- combos ---------- */
    const fetchUsersLite = useCallback(async () => {
        try {
            setUsersLoading(true);
            const { items } = await listUsers({ pageSize: 300, q: "" });
            setUserOptions(
                (items ?? []).map((u: User) => ({
                    id: u.id,
                    label: u.username || `${u.first_name ?? ""} ${u.last_name ?? ""}`.trim() || String(u.id),
                }))
            );
        } catch (e: any) {
            toast.error(e?.message || "No se pudieron cargar usuarios");
        } finally {
            setUsersLoading(false);
        }
    }, []);
    useEffect(() => {
        fetchUsersLite();
    }, [fetchUsersLite]);

    const fetchUnidadesLite = useCallback(async () => {
        try {
            setUnidadesLoading(true);
            const opts = await listUnidadesLite();
            setUnidadOptions(opts);
        } catch (e: any) {
            toast.error(e?.message || "No se pudieron cargar unidades");
        } finally {
            setUnidadesLoading(false);
        }
    }, []);
    useEffect(() => {
        fetchUnidadesLite();
    }, [fetchUnidadesLite]);

    /* ---------- form helpers ---------- */
    const resetFormState = () => {
        setShowForm(false);
        setEditing(null);
    };

    const openCreate = () => {
        resetFormState();
        setEditing({
            user: "",
            unidad: "",
            rol_en_unidad: "HAB",
            estado: "ACT",
            fecha_inicio: new Date().toISOString().slice(0, 10),
            fecha_fin: "",
            es_principal: false,
            observacion: "",
        });
        setShowForm(true);
    };

    const openEdit = (a: UsuarioUnidad) => {
        resetFormState();
        setEditing({
            id: a.id,
            user: a.user ?? "",
            unidad: a.unidad ?? "",
            rol_en_unidad: a.rol_en_unidad,
            estado: a.estado,
            fecha_inicio: a.fecha_inicio ?? "",
            fecha_fin: a.fecha_fin ?? "",
            es_principal: !!a.es_principal,
            observacion: a.observacion ?? "",
        });
        setShowForm(true);
    };

    const openView = (a: UsuarioUnidad) => setViewItem(a);

    const onSubmit = async (e: React.FormEvent) => {
        e.preventDefault();
        if (!editing) return;

        if (!editing.user) {
            toast.error("Selecciona un usuario.");
            return;
        }
        if (!editing.unidad) {
            toast.error("Selecciona una unidad.");
            return;
        }
        if (!editing.rol_en_unidad) {
            toast.error("Selecciona un rol.");
            return;
        }

        setSaving(true);
        try {
            if (editing.id) {
                const p = updateUsuarioUnidad(
                    editing.id,
                    {
                        user: editing.user,
                        unidad: editing.unidad,
                        rol_en_unidad: editing.rol_en_unidad,
                        estado: editing.estado,
                        fecha_inicio: editing.fecha_inicio || null,
                        fecha_fin: editing.fecha_fin || null,
                        es_principal: editing.es_principal,
                        observacion: editing.observacion,
                    },
                    { partial: true }
                );
                toast.promise(p, {
                    loading: "Actualizando asignación…",
                    success: "Asignación actualizada",
                    error: (err) =>
                        err?.response?.data?.detail ||
                        err?.message ||
                        "Error al actualizar (revisa unicidad de principal o duplicidad activa).",
                });
                await p;
            } else {
                const p = createUsuarioUnidad({
                    user: editing.user,
                    unidad: editing.unidad,
                    rol_en_unidad: editing.rol_en_unidad,
                    estado: editing.estado,
                    fecha_inicio: editing.fecha_inicio || null,
                    fecha_fin: editing.fecha_fin || null,
                    es_principal: editing.es_principal,
                    observacion: editing.observacion,
                });
                toast.promise(p, {
                    loading: "Creando asignación…",
                    success: "Asignación creada",
                    error: (err) =>
                        err?.response?.data?.detail ||
                        err?.message ||
                        "Error al crear (revisa unicidad de principal o duplicidad activa).",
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

    /* ---------- acciones rápidas ---------- */
    const makePrincipal = async (row: UsuarioUnidad) => {
        const p = setAsignacionPrincipal(row.id, true);
        toast.promise(p, {
            loading: "Marcando como principal…",
            success: "Unidad marcada como principal",
            error: (err) => err?.message || "No se pudo marcar como principal",
        });
        await p;
        await fetchList();
    };

    const bajaAsignacion = async (row: UsuarioUnidad) => {
        const p = darDeBajaAsignacion(row.id);
        toast.promise(p, {
            loading: "Dando de baja…",
            success: "Asignación dada de baja",
            error: (err) => err?.message || "No se pudo dar de baja",
        });
        await p;
        await fetchList();
    };

    /* ---------- delete ---------- */
    const asignacionToDelete = confirmId != null ? items.find((i) => i.id === confirmId) : null;

    const onDelete = async () => {
        if (!confirmId) return;
        const id = confirmId;
        setDeleting(true);
        try {
            const p = deleteUsuarioUnidad(id);
            toast.promise(p, {
                loading: "Eliminando…",
                success: "Asignación eliminada",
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
    <div className="grid w-full grid-cols-1 gap-2 sm:w-auto sm:grid-cols-2 md:grid-cols-6">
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
    placeholder="Buscar por usuario, unidad…"
    className="w-full rounded-2xl border px-10 py-2 text-sm outline-none focus:ring-2 focus:ring-black/10"
        />
        </div>

    {/* usuario */}
    <select
        value={userFilter}
    onChange={(e) => {
        const v = e.target.value;
        setUserFilter(v === "" ? "" : Number(v));
        setPage(1);
    }}
    className="w-full rounded-2xl border px-3 py-2 text-sm outline-none focus:ring-2 focus:ring-black/10"
    title="Filtrar por usuario"
    >
    <option value="">{usersLoading ? "Cargando usuarios…" : "Todos los usuarios"}</option>
    {userOptions.map((u) => (
        <option key={u.id} value={String(u.id)}>
        {u.label}
        </option>
    ))}
    </select>

    {/* unidad */}
    <select
        value={unidadFilter}
    onChange={(e) => {
        const v = e.target.value;
        setUnidadFilter(v === "" ? "" : Number(v));
        setPage(1);
    }}
    className="w-full rounded-2xl border px-3 py-2 text-sm outline-none focus:ring-2 focus:ring-black/10"
    title="Filtrar por unidad"
    >
    <option value="">{unidadesLoading ? "Cargando unidades…" : "Todas las unidades"}</option>
    {unidadOptions.map((u) => (
        <option key={u.id} value={String(u.id)}>
        {u.label}
        </option>
    ))}
    </select>

    {/* rol */}
    <select
        value={rolFilter}
    onChange={(e) => {
        setRolFilter(e.target.value as RolEnUnidad | "");
        setPage(1);
    }}
    className="w-full rounded-2xl border px-3 py-2 text-sm outline-none focus:ring-2 focus:ring-black/10"
    title="Rol en unidad"
    >
    <option value="">Todos los roles</option>
    <option value="PROP">Propietario</option>
        <option value="INQ">Inquilino</option>
        <option value="HAB">Habitante</option>
        <option value="AUT">Autorizado</option>
        </select>

    {/* estado */}
    <select
        value={estadoFilter}
    onChange={(e) => {
        setEstadoFilter(e.target.value as EstadoAsignacion | "");
        setPage(1);
    }}
    className="w-full rounded-2xl border px-3 py-2 text-sm outline-none focus:ring-2 focus:ring-black/10"
    title="Estado"
    >
    <option value="">Todos los estados</option>
    <option value="ACT">Activo</option>
        <option value="INA">Inactivo</option>
        </select>

    {/* principal */}
    <select
        value={principalFilter}
    onChange={(e) => {
        setPrincipalFilter(e.target.value as "" | "true" | "false");
        setPage(1);
    }}
    className="w-full rounded-2xl border px-3 py-2 text-sm outline-none focus:ring-2 focus:ring-black/10"
    title="Principal"
    >
    <option value="">Principal: todos</option>
    <option value="true">Solo principal</option>
    <option value="false">No principal</option>
    </select>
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
    <option value="-created_at">Ordenar: más recientes</option>
    <option value="created_at">Ordenar: más antiguas</option>
    <option value="-es_principal,-created_at">Ordenar: principal primero</option>
    <option value="user">Ordenar: usuario</option>
    <option value="unidad">Ordenar: unidad</option>
    </select>

    <Badge>{total} asignaciones</Badge>
    <button
    onClick={openCreate}
    className="inline-flex items-center gap-2 rounded-2xl border px-3 py-2 text-sm font-medium transition hover:bg-black hover:text-white"
    >
    <svg className="h-4 w-4" viewBox="0 0 24 24" fill="none" stroke="currentColor">
    <path d="M12 5v14M5 12h14" strokeWidth="1.5" />
        </svg>
    Nueva asignación
    </button>
    </div>
    </div>

    {/* Tabla / Cards */}
    <div className="mt-4">
        {loading ? (
                <div className="flex items-center gap-2 text-sm text-gray-500">
                    <Spinner /> Cargando asignaciones…
          </div>
) : error ? (
        <div className="text-sm text-red-600">Error: {error}</div>
) : items.length === 0 ? (
        <div className="rounded-2xl border p-6 text-sm text-gray-600">No hay asignaciones.</div>
) : (
        <>
            {/* Desktop table */}
        <div className="hidden rounded-2xl border md:block">
    <div className="max-h=[60vh] overflow-y-auto overscroll-contain" style={{ scrollbarGutter: "stable" }}>
    <table className="w-full text-sm">
    <thead className="sticky top-0 z-10 bg-gray-50 text-left text-gray-600 shadow-sm">
    <tr>
        <th className="px-4 py-2">Usuario</th>
        <th className="px-4 py-2">Unidad</th>
        <th className="px-4 py-2">Rol</th>
        <th className="px-4 py-2">Estado</th>
        <th className="px-4 py-2">Inicio</th>
        <th className="px-4 py-2">Fin</th>
        <th className="px-4 py-2">Principal</th>
        <th className="w-64 px-4 py-2 text-right">Acciones</th>
        </tr>
        </thead>
        <tbody>
        {items.map((a) => (
                <tr key={a.id} className="border-t">
            <td className="px-4 py-2 font-medium text-gray-900">
                {a.user_username ?? a.user}
                </td>
                <td className="px-4 py-2">
                {a.bloque_nombre ? `${a.bloque_nombre} · ` : ""}
    {a.piso_nombre ? `${a.piso_nombre} · ` : ""}
    {a.unidad_numero ?? a.unidad}
    </td>
    <td className="px-4 py-2">{ROL_EN_UNIDAD_LABEL[a.rol_en_unidad]}</td>
        <td className="px-4 py-2">
    <Badge variant={estadoVariant(a.estado)}>{ESTADO_ASIG_LABEL[a.estado]}</Badge>
    </td>
    <td className="px-4 py-2">{a.fecha_inicio ?? "—"}</td>
        <td className="px-4 py-2">{a.fecha_fin ?? "—"}</td>
        <td className="px-4 py-2">{a.es_principal ? "Sí" : "No"}</td>
        <td className="px-4 py-2">
    <div className="flex items-center justify-end gap-4">
    <button
        className="inline-flex items-center gap-1.5 text-gray-700 hover:text-black hover:underline"
    onClick={() => openView(a)}
    title="Ver detalle"
    >
    <IconEye className="h-4 w-4" />
        <span>Ver</span>
        </button>

        <button
    className="inline-flex items-center gap-1.5 text-gray-700 hover:text-black hover:underline"
    onClick={() => openEdit(a)}
>
    <IconEdit className="h-4 w-4" />
        <span>Editar</span>
        </button>

    {a.estado === "ACT" && !a.es_principal && (
        <button
            className="inline-flex items-center gap-1.5 text-amber-700 hover:underline"
        onClick={() => makePrincipal(a)}
        title="Marcar como principal"
        >
        <IconStar className="h-4 w-4" />
            <span>Principal</span>
            </button>
    )}

    {a.estado === "ACT" && (
        <button
            className="inline-flex items-center gap-1.5 text-gray-700 hover:text-black hover:underline"
        onClick={() => bajaAsignacion(a)}
        title="Dar de baja"
        >
        <IconDown className="h-4 w-4" />
            <span>Baja</span>
            </button>
    )}

    <button
        className="inline-flex items-center gap-1.5 text-red-600 hover:underline"
    onClick={() => setConfirmId(a.id)}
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
        {items.map((a) => (
                <div key={a.id} className="rounded-2xl border p-3">
            <div className="flex items-start justify-between gap-3">
            <div>
                <div className="text-sm font-semibold text-gray-900">
                {a.user_username ?? a.user}
                </div>
                <div className="text-xs text-gray-600">
                {(a.bloque_nombre ? `${a.bloque_nombre} · ` : "") +
                (a.piso_nombre ? `${a.piso_nombre} · ` : "") +
                (a.unidad_numero ?? a.unidad)}
        </div>
        <div className="mt-1 text-xs">{ROL_EN_UNIDAD_LABEL[a.rol_en_unidad]}</div>
        <div className="mt-1 text-xs">
    <Badge variant={estadoVariant(a.estado)}>{ESTADO_ASIG_LABEL[a.estado]}</Badge>
    {a.es_principal && <span className="ml-2 rounded-full bg-amber-100 px-2 py-0.5 text-xs text-amber-700">Principal</span>}
        </div>
        <div className="mt-1 grid grid-cols-2 gap-2 text-xs text-gray-700">
        <span>Inicio: {a.fecha_inicio ?? "—"}</span>
    <span>Fin: {a.fecha_fin ?? "—"}</span>
    </div>
    </div>
    <div className="flex flex-col items-end gap-1 text-xs">
    <button className="inline-flex items-center gap-1.5 text-gray-700 hover:text-black hover:underline" onClick={() => openView(a)}>
        <IconEye className="h-4 w-4" />
            Ver
            </button>
            <button className="inline-flex items-center gap-1.5 text-gray-700 hover:text-black hover:underline" onClick={() => openEdit(a)}>
        <IconEdit className="h-4 w-4" />
            Editar
            </button>
        {a.estado === "ACT" && !a.es_principal && (
            <button className="inline-flex items-center gap-1.5 text-amber-700 hover:underline" onClick={() => makePrincipal(a)}>
            <IconStar className="h-4 w-4" />
                Principal
                </button>
        )}
        {a.estado === "ACT" && (
            <button className="inline-flex items-center gap-1.5 text-gray-700 hover:text-black hover:underline" onClick={() => bajaAsignacion(a)}>
            <IconDown className="h-4 w-4" />
                Baja
                </button>
        )}
        <button className="inline-flex items-center gap-1.5 text-red-600 hover:underline" onClick={() => setConfirmId(a.id)}>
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
        <h3 className="text-lg font-semibold">{editing.id ? "Editar asignación" : "Nueva asignación"}</h3>
            <button className="rounded-full p-1 text-gray-500 hover:bg-gray-100" onClick={resetFormState} aria-label="Cerrar">
                ✕
              </button>
              </div>

              <form className="mt-3 space-y-3" onSubmit={onSubmit}>
    <div>
        <label className="text-sm text-gray-700">Usuario</label>
        <select
        className="mt-1 w-full rounded-xl border px-3 py-2 text-sm outline-none focus:ring-2 focus:ring-black/10"
        value={editing.user}
        onChange={(e) => setEditing((s) => ({ ...s!, user: e.target.value === "" ? "" : Number(e.target.value) }))}
        required
        >
        <option value="">{usersLoading ? "Cargando usuarios…" : "— Selecciona un usuario —"}</option>
        {userOptions.map((u) => (
            <option key={u.id} value={String(u.id)}>
            {u.label}
            </option>
        ))}
        </select>
        </div>

        <div>
        <label className="text-sm text-gray-700">Unidad</label>
            <select
        className="mt-1 w-full rounded-xl border px-3 py-2 text-sm outline-none focus:ring-2 focus:ring-black/10"
        value={editing.unidad}
        onChange={(e) => setEditing((s) => ({ ...s!, unidad: e.target.value === "" ? "" : Number(e.target.value) }))}
        required
        >
        <option value="">{unidadesLoading ? "Cargando unidades…" : "— Selecciona una unidad —"}</option>
        {unidadOptions.map((u) => (
            <option key={u.id} value={String(u.id)}>
            {u.label}
            </option>
        ))}
        </select>
        </div>

        <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
    <div>
        <label className="text-sm text-gray-700">Rol</label>
        <select
        className="mt-1 w-full rounded-xl border px-3 py-2 text-sm outline-none focus:ring-2 focus:ring-black/10"
        value={editing.rol_en_unidad}
        onChange={(e) => setEditing((s) => ({ ...s!, rol_en_unidad: e.target.value as RolEnUnidad }))}
        required
        >
        <option value="PROP">Propietario</option>
            <option value="INQ">Inquilino</option>
        <option value="HAB">Habitante</option>
        <option value="AUT">Autorizado</option>
    </select>
    </div>

    <div>
    <label className="text-sm text-gray-700">Estado</label>
        <select
        className="mt-1 w-full rounded-xl border px-3 py-2 text-sm outline-none focus:ring-2 focus:ring-black/10"
        value={editing.estado}
        onChange={(e) => setEditing((s) => ({ ...s!, estado: e.target.value as EstadoAsignacion }))}
        required
        >
        <option value="ACT">Activo</option>
            <option value="INA">Inactivo</option>
        </select>
        </div>
        </div>

        <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
    <div>
        <label className="text-sm text-gray-700">Fecha inicio</label>
    <input
        type="date"
        className="mt-1 w-full rounded-xl border px-3 py-2 text-sm outline-none focus:ring-2 focus:ring-black/10"
        value={editing.fecha_inicio ?? ""}
        onChange={(e) => setEditing((s) => ({ ...s!, fecha_inicio: e.target.value }))}
        />
        </div>
        <div>
        <label className="text-sm text-gray-700">Fecha fin</label>
    <input
        type="date"
        className="mt-1 w-full rounded-xl border px-3 py-2 text-sm outline-none focus:ring-2 focus:ring-black/10"
        value={editing.fecha_fin ?? ""}
        onChange={(e) => setEditing((s) => ({ ...s!, fecha_fin: e.target.value }))}
        />
        </div>
        </div>

        <div className="flex items-center justify-between">
    <label className="inline-flex cursor-pointer items-center gap-2 text-sm text-gray-700">
    <input
        type="checkbox"
        className="h-4 w-4"
        checked={editing.es_principal}
        onChange={(e) => setEditing((s) => ({ ...s!, es_principal: e.target.checked }))}
        />
        Marcar como principal
    </label>
    </div>

    <div>
    <label className="text-sm text-gray-700">Observación (opcional)</label>
        <input
        className="mt-1 w-full rounded-xl border px-3 py-2 text-sm outline-none focus:ring-2 focus:ring-black/10"
        value={editing.observacion ?? ""}
        onChange={(e) => setEditing((s) => ({ ...s!, observacion: e.target.value }))}
        placeholder="Notas internas…"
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

    {/* Modal Ver Detalle */}
    {viewItem && (
        <div
            className="fixed inset-0 z-50 grid place-items-center bg-black/40 p-4"
        role="dialog"
        aria-modal="true"
        onKeyDown={(e) => e.key === "Escape" && setViewItem(null)}
    >
        <div className="w-full max-w-lg rounded-2xl bg-white p-5 shadow-lg">
        <div className="flex items-center justify-between">
        <h3 className="text-lg font-semibold">Detalle de asignación</h3>
    <button className="rounded-full p-1 text-gray-500 hover:bg-gray-100" onClick={() => setViewItem(null)} aria-label="Cerrar">
                ✕
              </button>
              </div>

              <dl className="mt-4 space-y-2 text-sm">
    <div className="grid grid-cols-3 gap-2">
    <dt className="text-gray-500">Usuario</dt>
        <dd className="col-span-2">{viewItem.user_username ?? viewItem.user}</dd>
        </div>
        <div className="grid grid-cols-3 gap-2">
    <dt className="text-gray-500">Unidad</dt>
        <dd className="col-span-2">
        {(viewItem.bloque_nombre ? `${viewItem.bloque_nombre} · ` : "") +
        (viewItem.piso_nombre ? `${viewItem.piso_nombre} · ` : "") +
        (viewItem.unidad_numero ?? viewItem.unidad)}
        </dd>
        </div>
        <div className="grid grid-cols-3 gap-2">
    <dt className="text-gray-500">Rol</dt>
        <dd className="col-span-2">{ROL_EN_UNIDAD_LABEL[viewItem.rol_en_unidad]}</dd>
        </div>
        <div className="grid grid-cols-3 gap-2">
    <dt className="text-gray-500">Estado</dt>
        <dd className="col-span-2">
    <Badge variant={estadoVariant(viewItem.estado)}>{ESTADO_ASIG_LABEL[viewItem.estado]}</Badge>
    </dd>
    </div>
    <div className="grid grid-cols-3 gap-2">
    <dt className="text-gray-500">Vigencia</dt>
        <dd className="col-span-2">
        {viewItem.fecha_inicio ?? "—"} → {viewItem.fecha_fin ?? "—"}
        </dd>
        </div>
        <div className="grid grid-cols-3 gap-2">
    <dt className="text-gray-500">Principal</dt>
        <dd className="col-span-2">{viewItem.es_principal ? "Sí" : "No"}</dd>
        </div>
        {viewItem.observacion && (
            <div className="grid grid-cols-3 gap-2">
            <dt className="text-gray-500">Obs</dt>
                <dd className="col-span-2">{viewItem.observacion}</dd>
            </div>
        )}
        </dl>

        <div className="mt-4 flex justify-end gap-2">
    <button className="rounded-xl border px-3 py-2 text-sm" onClick={() => setViewItem(null)}>
        Cerrar
        </button>
        </div>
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
        <h3 className="text-lg font-semibold">Eliminar asignación</h3>
    <button className="rounded-full p-1 text-gray-500 hover:bg-gray-100" onClick={() => setConfirmId(null)} aria-label="Cerrar">
                ✕
              </button>
              </div>
              <p className="mt-2 text-sm text-gray-600">
              ¿Seguro que deseas eliminar la asignación de <b>{asignacionToDelete?.user_username ?? asignacionToDelete?.user}</b>?
        Esta acción no se puede deshacer.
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

    /* ======== Iconos ======== */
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
    function IconStar(props: React.SVGProps<SVGSVGElement>) {
        return (
            <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" {...props}>
        <path strokeWidth="1.5" strokeLinecap="round" strokeLinejoin="round" d="M12 3l2.9 5.9L21 10l-4.5 4.2L17.8 21 12 18.3 6.2 21l1.3-6.8L3 10l6.1-1.1L12 3z" />
            </svg>
    );
    }
    function IconDown(props: React.SVGProps<SVGSVGElement>) {
        return (
            <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" {...props}>
        <path strokeWidth="1.5" strokeLinecap="round" strokeLinejoin="round" d="M12 5v14m0 0-5-5m5 5 5-5" />
            </svg>
    );
    }
}
