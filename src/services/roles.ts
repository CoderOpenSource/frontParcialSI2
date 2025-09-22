// services/roles.ts
import { api } from "./api";

/* =========================
   Tipos / Constantes
   ========================= */

export type Permission = {
    id: number;
    name: string;
    codename: string;
    content_type: number; // id del content type
    app_label: string;    // viene del serializer (content_type.app_label)
};

export type RoleGroup = {
    id: number;
    name: string;
    // Para crear/editar enviar "permissions" (ids)
    permissions?: number[];
    // Para lectura, viene "permissions_detail"
    permissions_detail?: Permission[];
};

export type ListParams = {
    q?: string;
    app?: string;         // solo para permisos
    page?: number;
    pageSize?: number;
};

type DRFPage<T> = {
    count: number;
    next: string | null;
    previous: string | null;
    results: T[];
};

/* =========================
   Helpers
   ========================= */

const normalizePermission = (p: Permission): Permission => ({ ...p });
const normalizeRoleGroup = (g: RoleGroup): RoleGroup => ({ ...g });

function buildQS(params: ListParams = {}, extra: Record<string, string> = {}) {
    const qs = new URLSearchParams();
    if (params.q) qs.set("q", params.q);
    if (params.app) qs.set("app", params.app);
    if (params.page) qs.set("page", String(params.page));
    if (params.pageSize) qs.set("page_size", String(params.pageSize));
    for (const [k, v] of Object.entries(extra)) qs.set(k, v);
    // cache-buster
    qs.set("_", String(Date.now()));
    return qs.toString();
}

/* =========================
   PERMISSIONS (solo lectura)
   ========================= */

/**
 * Lista permisos (paginado si el backend lo habilita).
 * Filtros: ?q=texto & app=app_label
 */
export async function listPermissions(params: ListParams = {}) {
    const qs = buildQS(params);
    const data = await api.get<DRFPage<Permission> | Permission[]>(`/permissions/?${qs}`);
    if (Array.isArray(data)) {
        return { items: data.map(normalizePermission), total: data.length };
    }
    return {
        items: (data.results ?? []).map(normalizePermission),
        total: data.count ?? 0,
    };
}

/** Obtiene un permiso por id (si necesitas detalle puntual). */
export async function getPermission(id: number) {
    const p = await api.get<Permission>(`/permissions/${id}/`);
    return normalizePermission(p);
}

/**
 * Utilidad: trae todos los permisos (paginando) y los agrupa por app_label.
 * Útil para construir un selector por módulos.
 */
export async function getAllPermissionsGroupedByApp() {
    const items: Permission[] = [];
    let page = 1;
    let keep = true;

    while (keep) {
        const { items: chunk, total } = await listPermissions({ page, pageSize: 200 });
        items.push(...chunk);
        const fetched = page * 200;
        keep = fetched < total;
        page += 1;
    }

    const grouped: Record<string, Permission[]> = {};
    for (const p of items) {
        if (!grouped[p.app_label]) grouped[p.app_label] = [];
        grouped[p.app_label].push(p);
    }
    // opcional: ordenar dentro de cada app por codename
    for (const app of Object.keys(grouped)) {
        grouped[app].sort((a, b) => a.codename.localeCompare(b.codename));
    }
    return grouped;
}

/* =========================
   ROLES (Groups) CRUD
   ========================= */

/**
 * Lista roles (Groups). Filtro ?q=texto (name).
 */
export async function listRoles(params: Pick<ListParams, "q" | "page" | "pageSize"> = {}) {
    const qs = buildQS(params);
    const data = await api.get<DRFPage<RoleGroup> | RoleGroup[]>(`/roles/?${qs}`);
    if (Array.isArray(data)) {
        return { items: data.map(normalizeRoleGroup), total: data.length };
    }
    return {
        items: (data.results ?? []).map(normalizeRoleGroup),
        total: data.count ?? 0,
    };
}

export async function getRole(id: number) {
    const r = await api.get<RoleGroup>(`/roles/${id}/`);
    return normalizeRoleGroup(r);
}

/**
 * Crea un rol con nombre y permisos (ids).
 * Ej:
 * createRole({ name: "RESIDENTE_BASICO", permissions: [12,34,56] })
 */
export async function createRole(body: { name: string; permissions?: number[] }) {
    const r = await api.post<RoleGroup>("/roles/", body);
    return normalizeRoleGroup(r);
}

/** Actualiza nombre/permisos del rol. */
export async function updateRole(id: number, body: { name?: string; permissions?: number[] }) {
    const r = await api.put<RoleGroup>(`/roles/${id}/`, body);
    return normalizeRoleGroup(r);
}

/** Elimina un rol. */
export async function deleteRole(id: number) {
    await api.delete<void>(`/roles/${id}/`);
    return { ok: true };
}

/* =========================
   Operaciones útiles extra
   ========================= */

/**
 * (Opcional) Asigna grupos a un usuario (si agregaste la acción /users/:id/set-groups/).
 * body: { groups: [1,2,3] }
 */
export async function setUserGroups(userId: number | string, groupIds: number[]) {
    return api.post<{ detail: string }>(`/users/${userId}/set-groups/`, { groups: groupIds });
}
