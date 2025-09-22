import { useEffect, useMemo, useRef, useState, useCallback } from "react";
import { toast } from "sonner";
import {
    createUser,
    deleteUser,
    listUsers,
    updateUser,
    type User,
    type Role,
    ROLES_UI,
} from "../../services/users.ts";

/* =========================
   Helpers UI
   ========================= */

const roleLabel = (r?: Role) => {
    switch (r) {
        case "ADMIN": return "Administrador";
        case "CONT":  return "Contabilidad";
        case "RESI":  return "Residente";
        case "GUAR":  return "Guardia";
        case "MANT":  return "Mantenimiento";
        default:      return "—";
    }
};

type FormUser = {
    id?: User["id"];
    username: string;
    email: string;
    role: Role;
    password?: string;
    first_name?: string;
    last_name?: string;
    is_active?: boolean;
};

const Spinner = () => (
    <svg className="h-4 w-4 animate-spin" viewBox="0 0 24 24">
        <circle className="opacity-25" cx="12" cy="12" r="10" stroke="currentColor" strokeWidth="4" />
        <path className="opacity-75" fill="currentColor" d="M4 12a8 8 0 0 1 8-8v4a4 4 0 0 0-4 4H4z" />
    </svg>
);

const Badge = ({ children, variant = "muted" }: { children: React.ReactNode; variant?: "success" | "muted" }) => {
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

/* =========================
   Componente
   ========================= */

export default function UsuariosView() {
    const [q, setQ] = useState("");
    const [page, setPage] = useState(1);
    const [pageSize] = useState(10);
    const [total, setTotal] = useState(0);
    const [items, setItems] = useState<User[]>([]);
    const [loading, setLoading] = useState(true);
    const [error, setError] = useState<string | null>(null);
    const qDebounced = useDebouncedValue(q, 350);

    const [showForm, setShowForm] = useState(false);
    const [editing, setEditing] = useState<FormUser | null>(null);
    const [saving, setSaving] = useState(false);

    const [confirmId, setConfirmId] = useState<User["id"] | null>(null);
    const [deleting, setDeleting] = useState(false);

    // 📷 Foto
    const [avatarFile, setAvatarFile] = useState<File | null>(null);
    const [removeAvatar, setRemoveAvatar] = useState(false);

    // 👁️ Modal de detalle
    const [viewUser, setViewUser] = useState<User | null>(null);

    const replaceItem = useCallback((updated: User) => {
        setItems((prev) => prev.map((u) => (u.id === updated.id ? { ...u, ...updated } : u)));
    }, []);
    const addItem = useCallback((created: User) => {
        setItems((prev) => [created, ...prev]);
    }, []);
    const removeItemFromState = useCallback((id: User["id"]) => {
        setItems((prev) => prev.filter((u) => u.id !== id));
    }, []);

    const totalPages = useMemo(() => Math.max(1, Math.ceil(total / pageSize)), [total, pageSize]);

    // ------- Data load -------
    const reqSeqRef = useRef(0);

    const fetchList = useCallback(async () => {
        const mySeq = ++reqSeqRef.current;
        try {
            setLoading(true);
            const { items, total } = await listUsers({ q: qDebounced, page, pageSize });
            if (reqSeqRef.current !== mySeq) return;
            setItems(items ?? []);
            setTotal(Number(total ?? 0));
            setError(null);
        } catch (e: any) {
            if (reqSeqRef.current !== mySeq) return;
            const msg = e?.message || "Error cargando usuarios";
            setError(msg);
            toast.error(msg);
        } finally {
            if (reqSeqRef.current === mySeq) setLoading(false);
        }
    }, [qDebounced, page, pageSize]);

    useEffect(() => { fetchList(); }, [fetchList]);

    // ------- Form helpers -------
    const openCreate = () => {
        setEditing({
            username: "",
            email: "",
            role: "RESI",
            first_name: "",
            last_name: "",
            password: "",
            is_active: true,
        });
        setAvatarFile(null);
        setRemoveAvatar(false);
        setShowForm(true);
    };

    const openEdit = (u: User) => {
        setEditing({
            id: u.id,
            username: u.username,
            email: u.email ?? "",
            role: (u.role as Role) ?? "RESI",
            first_name: u.first_name ?? "",
            last_name: u.last_name ?? "",
            is_active: u.is_active ?? true,
        });
        setAvatarFile(null);
        setRemoveAvatar(false);
        setShowForm(true);
    };

    const openView = (u: User) => setViewUser(u);

    // URL de preview (prioriza archivo nuevo)
    const currentEditingUser = editing?.id ? items.find(i => i.id === editing.id) : null;
    const avatarPreviewUrl = useMemo(() => {
        if (avatarFile) return URL.createObjectURL(avatarFile);
        return currentEditingUser?.avatar_url || currentEditingUser?.avatar || null;
    }, [avatarFile, currentEditingUser?.avatar_url, currentEditingUser?.avatar]);

    // ------- Submit -------
    const onSubmit = async (e: React.FormEvent) => {
        e.preventDefault();
        if (!editing) return;

        setSaving(true);
        try {
            if (editing.id) {
                // EDITAR
                const body: any = {
                    username: editing.username,
                    email: editing.email,
                    role: editing.role,
                    first_name: editing.first_name,
                    last_name: editing.last_name,
                    is_active: editing.is_active,
                    ...(editing.password ? { password: editing.password } : {}),
                };
                // 📷 foto
                if (avatarFile) {
                    body.avatar = avatarFile;           // multipart
                } else if (removeAvatar) {
                    body.avatar = null;                 // JSON con avatar:"" → borra
                }
                const p = updateUser(editing.id, body, { partial: true });
                toast.promise(p, {
                    loading: "Actualizando usuario…",
                    success: "Usuario actualizado",
                    error: (err) => err?.message || "Error al actualizar",
                });
                const updated = await p;
                replaceItem(updated);
            } else {
                // CREAR
                const body: any = {
                    username: editing.username,
                    email: editing.email,
                    role: editing.role,
                    ...(editing.password ? { password: editing.password } : {}),
                    first_name: editing.first_name,
                    last_name: editing.last_name,
                    is_active: editing.is_active,
                };
                if (avatarFile) body.avatar = avatarFile; // multipart en create
                const p = createUser(body);
                toast.promise(p, {
                    loading: "Creando usuario…",
                    success: "Usuario creado",
                    error: (err) => err?.message || "Error al crear",
                });
                const created = await p;
                addItem(created);
                setTotal((t) => t + 1);
            }
            setShowForm(false);
            setAvatarFile(null);
            setRemoveAvatar(false);
            await fetchList();
        } finally {
            setSaving(false);
        }
    };

    // ------- Delete -------
    const userToDelete = confirmId != null ? items.find((i) => i.id === confirmId) : null;

    const onDelete = async () => {
        if (!confirmId) return;
        const id = confirmId;
        setDeleting(true);
        try {
            const p = deleteUser(id);
            toast.promise(p, {
                loading: "Eliminando…",
                success: "Usuario eliminado",
                error: (err) => err?.message || "Error al eliminar",
            });
            await p;
            removeItemFromState(id);
            setTotal((t) => Math.max(0, t - 1));
            setConfirmId(null);
            await fetchList();
        } finally {
            setDeleting(false);
        }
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
                        onChange={(e) => { setQ(e.target.value); setPage(1); }}
                        placeholder="Buscar por usuario o email…"
                        className="w-full rounded-2xl border px-10 py-2 text-sm outline-none focus:ring-2 focus:ring-black/10"
                    />
                </div>

                <div className="flex items-center gap-2">
                    <Badge>{total} usuarios</Badge>
                    <button
                        onClick={openCreate}
                        className="inline-flex items-center gap-2 rounded-2xl border px-3 py-2 text-sm font-medium transition hover:bg-black hover:text-white"
                    >
                        <svg className="h-4 w-4" viewBox="0 0 24 24" fill="none" stroke="currentColor">
                            <path d="M12 5v14M5 12h14" strokeWidth="1.5" />
                        </svg>
                        Nuevo usuario
                    </button>
                </div>
            </div>

            {/* Tabla */}
            <div className="mt-4">
                {loading ? (
                    <div className="flex items-center gap-2 text-sm text-gray-500">
                        <Spinner /> Cargando usuarios…
                    </div>
                ) : error ? (
                    <div className="text-sm text-red-600">Error: {error}</div>
                ) : items.length === 0 ? (
                    <div className="rounded-2xl border p-6 text-sm text-gray-600">No hay usuarios.</div>
                ) : (
                    <>
                        {/* Desktop table */}
                        <div className="hidden rounded-2xl border md:block">
                            <div className="max-h-[60vh] overflow-y-auto overscroll-contain" style={{ scrollbarGutter: "stable" }}>
                                <table className="w-full text-sm">
                                    <thead className="sticky top-0 z-10 bg-gray-50 text-left text-gray-600 shadow-sm">
                                    <tr>
                                        <th className="px-4 py-2 text-left">
                                            <div className="flex items-center gap-2">
                                                <IconUser className="h-4 w-4 text-gray-500" />
                                                <span>Usuario</span>
                                            </div>
                                        </th>
                                        <th className="px-4 py-2 text-left">
                                            <div className="flex items-center gap-2">
                                                <IconIdBadge className="h-4 w-4 text-gray-500" />
                                                <span>Nombre</span>
                                            </div>
                                        </th>
                                        <th className="px-4 py-2 text-left">
                                            <div className="flex items-center gap-2">
                                                <IconMail className="h-4 w-4 text-gray-500" />
                                                <span>Email</span>
                                            </div>
                                        </th>
                                        <th className="px-4 py-2 text-left">
                                            <div className="flex items-center gap-2">
                                                <IconShield className="h-4 w-4 text-gray-500" />
                                                <span>Rol</span>
                                            </div>
                                        </th>
                                        <th className="px-4 py-2 text-left">
                                            <div className="flex items-center gap-2">
                                                <IconCircle className="h-4 w-4 text-gray-500" />
                                                <span>Estado</span>
                                            </div>
                                        </th>
                                        <th className="w-48 px-4 py-2 text-right">
                                            <div className="flex items-center justify-end gap-2">
                                                <IconSettings className="h-4 w-4 text-gray-500" />
                                                <span>Acciones</span>
                                            </div>
                                        </th>
                                    </tr>
                                    </thead>

                                    <tbody>
                                    {items.map((u) => (
                                        <tr key={u.id} className="border-t">
                                            <td className="px-4 py-2 font-medium text-gray-900">{u.username}</td>
                                            <td className="px-4 py-2">
                                                {[u.first_name, u.last_name].filter(Boolean).join(" ") || "—"}
                                            </td>
                                            <td className="px-4 py-2">{u.email ?? "—"}</td>
                                            <td className="px-4 py-2">
                                                <Badge>{roleLabel(u.role as Role)}</Badge>
                                            </td>
                                            <td className="px-4 py-2">
                                                <Badge variant={u.is_active ? "success" : "muted"}>
                                                    {u.is_active ? "Activo" : "Inactivo"}
                                                </Badge>
                                            </td>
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
                                                        <svg className="h-4 w-4" viewBox="0 0 24 24" fill="none" stroke="currentColor">
                                                            <path
                                                                strokeWidth="1.5"
                                                                strokeLinecap="round"
                                                                strokeLinejoin="round"
                                                                d="M16.862 3.487a2.121 2.121 0 1 1 3 3L8.5 17.85 4 19l1.15-4.5L16.862 3.487z"
                                                            />
                                                        </svg>
                                                        <span>Editar</span>
                                                    </button>

                                                    <button
                                                        className="inline-flex items-center gap-1.5 text-red-600 hover:underline"
                                                        onClick={() => setConfirmId(u.id)}
                                                    >
                                                        <svg className="h-4 w-4" viewBox="0 0 24 24" fill="none" stroke="currentColor">
                                                            <path
                                                                strokeWidth="1.5"
                                                                strokeLinecap="round"
                                                                strokeLinejoin="round"
                                                                d="M6 7h12M9 7V5a1 1 0 0 1 1-1h4a1 1 0 0 1 1 1v2m-7 0v10a2 2 0 0 0 2 2h2a2 2 0 0 0 2-2V7"
                                                            />
                                                        </svg>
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
                            {items.map((u) => {
                                const fullName = [u.first_name, u.last_name].filter(Boolean).join(" ") || "—";
                                return (
                                    <div key={u.id} className="rounded-2xl border p-3">
                                        <dl className="grid grid-cols-3 gap-x-3 gap-y-1">
                                            <dt className="col-span-1 text-[10px] uppercase tracking-wide text-gray-500">Usuario</dt>
                                            <dd className="col-span-2 truncate text-sm font-medium text-gray-900">{u.username}</dd>

                                            <dt className="col-span-1 text-[10px] uppercase tracking-wide text-gray-500">Nombre</dt>
                                            <dd className="col-span-2 truncate text-xs text-gray-700">{fullName}</dd>

                                            <dt className="col-span-1 text-[10px] uppercase tracking-wide text-gray-500">Email</dt>
                                            <dd className="col-span-2 truncate text-xs text-gray-600">{u.email ?? "—"}</dd>

                                            <dt className="col-span-1 text-[10px] uppercase tracking-wide text-gray-500">Rol</dt>
                                            <dd className="col-span-2"><Badge>{roleLabel(u.role as Role)}</Badge></dd>

                                            <dt className="col-span-1 text-[10px] uppercase tracking-wide text-gray-500">Estado</dt>
                                            <dd className="col-span-2">
                                                <Badge variant={u.is_active ? "success" : "muted"}>
                                                    {u.is_active ? "Activo" : "Inactivo"}
                                                </Badge>
                                            </dd>
                                        </dl>

                                        <div className="mt-3 flex justify-end gap-4 text-xs">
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
                                                <svg className="h-4 w-4" viewBox="0 0 24 24" fill="none" stroke="currentColor">
                                                    <path strokeWidth="1.5" strokeLinecap="round" strokeLinejoin="round" d="M16.862 3.487a2.121 2.121 0 1 1 3 3L8.5 17.85 4 19l1.15-4.5L16.862 3.487z" />
                                                </svg>
                                                <span>Editar</span>
                                            </button>

                                            <button
                                                className="inline-flex items-center gap-1.5 text-red-600 hover:underline"
                                                onClick={() => setConfirmId(u.id)}
                                            >
                                                <svg className="h-4 w-4" viewBox="0 0 24 24" fill="none" stroke="currentColor">
                                                    <path strokeWidth="1.5" strokeLinecap="round" strokeLinejoin="round" d="M6 7h12M9 7V5a1 1 0 0 1 1-1h4a1 1 0 0 1 1 1v2m-7 0v10a2 2 0 0 0 2 2h2a2 2 0 0 0 2-2V7" />
                                                </svg>
                                                <span>Eliminar</span>
                                            </button>
                                        </div>
                                    </div>
                                );
                            })}
                        </div>

                        {/* Paginación */}
                        {!loading && !error && total > 0 && (
                            <div className="mt-4 flex flex-wrap items-center justify-between gap-3">
                                <div className="text-sm text-gray-600">
                                    Página {page} de {totalPages}
                                </div>

                                <div className="flex items-center gap-1">
                                    <button
                                        onClick={() => setPage((p) => Math.max(1, p - 1))}
                                        disabled={page <= 1}
                                        className="rounded-xl border px-3 py-1.5 text-sm disabled:opacity-50 hover:bg-black hover:text-white"
                                    >
                                        ← Anterior
                                    </button>

                                    {Array.from({ length: totalPages })
                                        .slice(Math.max(0, page - 3), Math.max(0, page - 3) + 5)
                                        .map((_, i) => {
                                            const n = Math.max(1, page - 2) + i;
                                            if (n > totalPages) return null;
                                            const active = n === page;
                                            return (
                                                <button
                                                    key={n}
                                                    onClick={() => setPage(n)}
                                                    className={`rounded-xl border px-3 py-1.5 text-sm ${
                                                        active ? "bg-black text-white" : "hover:bg-black hover:text-white"
                                                    }`}
                                                >
                                                    {n}
                                                </button>
                                            );
                                        })}

                                    <button
                                        onClick={() => setPage((p) => Math.min(totalPages, p + 1))}
                                        disabled={page >= totalPages}
                                        className="rounded-xl border px-3 py-1.5 text-sm disabled:opacity-50 hover:bg-black hover:text-white"
                                    >
                                        Siguiente →
                                    </button>
                                </div>
                            </div>
                        )}
                    </>
                )}
            </div>

            {/* Modal Crear/Editar */}
            {showForm && editing && (
                <div
                    className="fixed inset-0 z-50 grid place-items-center bg-black/40 p-4"
                    role="dialog"
                    aria-modal="true"
                    onKeyDown={(e) => e.key === "Escape" && setShowForm(false)}
                >
                    <div className="w-full max-w-md rounded-2xl bg-white p-5 shadow-lg">
                        <div className="flex items-center justify-between">
                            <h3 className="text-lg font-semibold">{editing.id ? "Editar usuario" : "Nuevo usuario"}</h3>
                            <button className="rounded-full p-1 text-gray-500 hover:bg-gray-100" onClick={() => setShowForm(false)} aria-label="Cerrar">✕</button>
                        </div>

                        <form className="mt-3 space-y-3" onSubmit={onSubmit}>
                            <div>
                                <label className="text-sm text-gray-700">Usuario</label>
                                <input
                                    className="mt-1 w-full rounded-xl border px-3 py-2 text-sm outline-none focus:ring-2 focus:ring-black/10"
                                    value={editing.username}
                                    onChange={(e) => setEditing((s) => ({ ...s!, username: e.target.value }))}
                                    required
                                />
                            </div>
                            <div>
                                <label className="text-sm text-gray-700">Email</label>
                                <input
                                    type="email"
                                    className="mt-1 w-full rounded-xl border px-3 py-2 text-sm outline-none focus:ring-2 focus:ring-black/10"
                                    value={editing.email}
                                    onChange={(e) => setEditing((s) => ({ ...s!, email: e.target.value }))}
                                    required
                                />
                            </div>

                            <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
                                <div>
                                    <label className="text-sm text-gray-700">Nombre</label>
                                    <input
                                        className="mt-1 w-full rounded-xl border px-3 py-2 text-sm outline-none focus:ring-2 focus:ring-black/10"
                                        value={editing.first_name ?? ""}
                                        onChange={(e) => setEditing((s) => ({ ...s!, first_name: e.target.value }))}
                                    />
                                </div>
                                <div>
                                    <label className="text-sm text-gray-700">Apellido</label>
                                    <input
                                        className="mt-1 w-full rounded-xl border px-3 py-2 text-sm outline-none focus:ring-2 focus:ring-black/10"
                                        value={editing.last_name ?? ""}
                                        onChange={(e) => setEditing((s) => ({ ...s!, last_name: e.target.value }))}
                                    />
                                </div>
                            </div>

                            <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
                                <div>
                                    <label className="text-sm text-gray-700">Rol</label>
                                    <select
                                        className="mt-1 w-full rounded-xl border px-3 py-2 text-sm outline-none focus:ring-2 focus:ring-black/10"
                                        value={editing.role}
                                        onChange={(e) => {
                                            const newRole = e.target.value as Role;
                                            setEditing((s) => ({ ...s!, role: newRole }));
                                        }}
                                    >
                                        {ROLES_UI.map((r) => (
                                            <option key={r} value={r}>
                                                {roleLabel(r)}
                                            </option>
                                        ))}
                                    </select>
                                </div>

                                {/* Estado */}
                                <div className="flex items-end">
                                    <label className="inline-flex cursor-pointer items-center gap-2 text-sm text-gray-700">
                                        <input
                                            type="checkbox"
                                            className="h-4 w-4"
                                            checked={editing.is_active ?? true}
                                            onChange={(e) => setEditing((s) => ({ ...s!, is_active: e.target.checked }))}
                                        />
                                        Activo
                                    </label>
                                </div>
                            </div>

                            {/* 📷 Foto */}
                            <div>
                                <label className="text-sm text-gray-700">Foto (avatar)</label>
                                <div className="mt-1 flex items-center gap-3">
                                    <div className="h-14 w-14 overflow-hidden rounded-full border bg-gray-50">
                                        {avatarPreviewUrl ? (
                                            <img src={avatarPreviewUrl} alt="avatar" className="h-full w-full object-cover" />
                                        ) : (
                                            <div className="flex h-full w-full items-center justify-center text-xs text-gray-400">
                                                Sin foto
                                            </div>
                                        )}
                                    </div>
                                    <div className="flex-1">
                                        <input
                                            type="file"
                                            accept="image/*"
                                            className="w-full rounded-xl border px-3 py-2 text-sm"
                                            onChange={(e) => {
                                                const f = e.target.files?.[0] ?? null;
                                                setAvatarFile(f);
                                                if (f) setRemoveAvatar(false);
                                            }}
                                        />
                                        <div className="mt-2 flex items-center gap-3">
                                            <label className="inline-flex items-center gap-2 text-sm text-gray-700">
                                                <input
                                                    type="checkbox"
                                                    className="h-4 w-4"
                                                    checked={removeAvatar}
                                                    onChange={(e) => {
                                                        setRemoveAvatar(e.target.checked);
                                                        if (e.target.checked) setAvatarFile(null);
                                                    }}
                                                    disabled={!editing.id && !avatarFile}
                                                    title="Quitar foto"
                                                />
                                                Quitar foto
                                            </label>
                                            {avatarFile && (
                                                <button
                                                    type="button"
                                                    className="rounded-xl border px-2 py-1 text-xs"
                                                    onClick={() => setAvatarFile(null)}
                                                >
                                                    Limpiar selección
                                                </button>
                                            )}
                                        </div>
                                        <p className="mt-1 text-xs text-gray-500">Puedes subir JPG/PNG. Si marcas “Quitar foto”, se eliminará.</p>
                                    </div>
                                </div>
                            </div>

                            <div>
                                <label className="text-sm text-gray-700">
                                    Contraseña {editing.id && <span className="text-gray-500">(opcional)</span>}
                                </label>
                                <input
                                    type="password"
                                    className="mt-1 w-full rounded-xl border px-3 py-2 text-sm outline-none focus:ring-2 focus:ring-black/10"
                                    value={editing.password ?? ""}
                                    onChange={(e) => setEditing((s) => ({ ...s!, password: e.target.value }))}
                                    placeholder={editing.id ? "Dejar vacío para no cambiar" : "Mín. 6 caracteres"}
                                />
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

            {/* Modal Ver Detalle (👁️) */}
            {viewUser && (
                <div
                    className="fixed inset-0 z-50 grid place-items-center bg-black/40 p-4"
                    role="dialog"
                    aria-modal="true"
                    onKeyDown={(e) => e.key === "Escape" && setViewUser(null)}
                >
                    <div className="w-full max-w-md rounded-2xl bg-white p-5 shadow-lg">
                        <div className="flex items-center justify-between">
                            <h3 className="text-lg font-semibold">Detalle de usuario</h3>
                            <button className="rounded-full p-1 text-gray-500 hover:bg-gray-100" onClick={() => setViewUser(null)} aria-label="Cerrar">✕</button>
                        </div>

                        <div className="mt-3 flex items-center gap-4">
                            <div className="h-16 w-16 overflow-hidden rounded-full border bg-gray-50">
                                {viewUser.avatar_url || viewUser.avatar ? (
                                    <img
                                        src={(viewUser.avatar_url || viewUser.avatar) as string}
                                        alt="avatar"
                                        className="h-full w-full object-cover"
                                    />
                                ) : (
                                    <div className="flex h-full w-full items-center justify-center text-xs text-gray-400">Sin foto</div>
                                )}
                            </div>
                            <div>
                                <div className="text-base font-semibold text-gray-900">{viewUser.username}</div>
                                <div className="text-sm text-gray-600">
                                    {([viewUser.first_name, viewUser.last_name].filter(Boolean).join(" ")) || "—"}
                                </div>
                                <div className="mt-1 text-xs">
                                    <Badge>{roleLabel(viewUser.role)}</Badge>
                                </div>
                            </div>
                        </div>

                        <dl className="mt-4 space-y-2 text-sm">
                            <div className="grid grid-cols-3 gap-2">
                                <dt className="text-gray-500">Email</dt>
                                <dd className="col-span-2">{viewUser.email ?? "—"}</dd>
                            </div>
                            <div className="grid grid-cols-3 gap-2">
                                <dt className="text-gray-500">Estado</dt>
                                <dd className="col-span-2">{viewUser.is_active ? "Activo" : "Inactivo"}</dd>
                            </div>
                            <div className="grid grid-cols-3 gap-2">
                                <dt className="text-gray-500">Creado</dt>
                                <dd className="col-span-2">{viewUser.date_joined ? new Date(viewUser.date_joined).toLocaleString() : "—"}</dd>
                            </div>
                            {viewUser.last_password_change && (
                                <div className="grid grid-cols-3 gap-2">
                                    <dt className="text-gray-500">Últ. cambio pass</dt>
                                    <dd className="col-span-2">{new Date(viewUser.last_password_change).toLocaleString()}</dd>
                                </div>
                            )}
                        </dl>

                        <div className="mt-4 flex justify-end gap-2">
                            <button className="rounded-xl border px-3 py-2 text-sm" onClick={() => setViewUser(null)}>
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
                            <h3 className="text-lg font-semibold">Eliminar usuario</h3>
                            <button className="rounded-full p-1 text-gray-500 hover:bg-gray-100" onClick={() => setConfirmId(null)} aria-label="Cerrar">✕</button>
                        </div>
                        <p className="mt-2 text-sm text-gray-600">
                            ¿Seguro que deseas eliminar <b>{userToDelete?.username}</b>
                            {userToDelete?.email ? ` (${userToDelete.email})` : ""}? Esta acción no se puede deshacer.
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
    function IconUser(props: React.SVGProps<SVGSVGElement>) {
        return (
            <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" {...props}>
                <circle cx="12" cy="8" r="4" strokeWidth="1.5" />
                <path strokeWidth="1.5" d="M4 20a8 8 0 0 1 16 0" />
            </svg>
        );
    }
    function IconIdBadge(props: React.SVGProps<SVGSVGElement>) {
        return (
            <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" {...props}>
                <rect x="5" y="3" width="14" height="18" rx="2" strokeWidth="1.5" />
                <path strokeWidth="1.5" d="M9 7h6M9 11h6" />
                <circle cx="12" cy="16.5" r="2" strokeWidth="1.5" />
            </svg>
        );
    }
    function IconMail(props: React.SVGProps<SVGSVGElement>) {
        return (
            <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" {...props}>
                <rect x="3" y="5" width="18" height="14" rx="2" strokeWidth="1.5" />
                <path strokeWidth="1.5" d="M3 7l9 6 9-6" />
            </svg>
        );
    }
    function IconShield(props: React.SVGProps<SVGSVGElement>) {
        return (
            <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" {...props}>
                <path strokeWidth="1.5" d="M12 3l8 4v5c0 5-3.5 9-8 9s-8-4-8-9V7l8-4z" />
            </svg>
        );
    }
    function IconCircle(props: React.SVGProps<SVGSVGElement>) {
        return (
            <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" {...props}>
                <circle cx="12" cy="12" r="9" strokeWidth="1.5" />
            </svg>
        );
    }
    function IconSettings(props: React.SVGProps<SVGSVGElement>) {
        return (
            <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" {...props}>
                <path strokeWidth="1.5" d="M12 15a3 3 0 1 0 0-6 3 3 0 0 0 0 6Z" />
                <path strokeWidth="1.5" d="M19.4 15a1.7 1.7 0 0 0 .3 1.9l.1.1a2 2 0 0 1-2.8 2.8l-.1-.1a1.7 1.7 0 0 0-1.9-.3 1.7 1.7 0 0 0-1 1.5V21a2 2 0 0 1-4 0v-.1a1.7 1.7 0 0 0-1-1.5 1.7 1.7 0 0 0-1.9.3l-.1.1A2 2 0 1 1 4.2 17l.1-.1a1.7 1.7 0 0 0 .3-1.9 1.7 1.7 0 0 0-1.5-1H3a2 2 0 0 1 0-4h.1a1.7 1.7 0 0 0 1.5-1Z" />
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
