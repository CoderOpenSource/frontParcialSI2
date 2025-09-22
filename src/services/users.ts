// services/users.ts
import { api } from "./api";

/* =========================
   Tipos / Constantes
   ========================= */

export type Role = "ADMIN" | "CONT" | "RESI" | "GUAR" | "MANT";

/** Roles que probablemente asignes desde UI (deja ADMIN para superusuarios). */
export const ROLES_UI: Role[] = ["CONT", "RESI", "GUAR", "MANT"];

export type User = {
    id: number | string;
    username: string;
    email: string | null;
    role: Role;

    fcm_token?: string;
    is_active?: boolean;
    must_change_password?: boolean;
    last_password_change?: string | null;
    date_joined?: string;
    first_name?: string;
    last_name?: string;

    /** Fotos (lectura) */
    avatar?: string | null;     // DRF puede devolver la URL aquí si use_url, por eso la mantenemos
    avatar_url?: string | null; // URL amigable/absoluta del serializer
};

export type ListUsersParams = { q?: string; page?: number; pageSize?: number };

type DRFPage<T> = {
    count: number;
    next: string | null;
    previous: string | null;
    results: T[];
};

/* =========================
   Helpers
   ========================= */

const normalizeUser = (u: User): User => ({
    ...u,
});

/** Limpia string opcional */
const clean = (v?: string | null) => {
    const s = (v ?? "").trim();
    return s.length ? s : undefined;
};

/* =========================
   Body / Transform
   ========================= */

export type UpsertUserBody = Partial<
    Pick<
        User,
        | "username"
        | "email"
        | "role"
        | "first_name"
        | "last_name"
        | "fcm_token"
        | "is_active"
    >
> & {
    password?: string;               // opcional (crear / forzar cambio)
    avatar?: File | Blob | null;     // archivo (subir) o null (borrar)
};

const toServerJson = (body: UpsertUserBody) => {
    const payload: Record<string, any> = { ...body };

    // limpiar strings vacíos
    if (payload.first_name !== undefined) payload.first_name = clean(payload.first_name);
    if (payload.last_name !== undefined) payload.last_name = clean(payload.last_name);

    // manejar borrado de avatar (null -> "")
    if (body.avatar === null) {
        payload.avatar = ""; // el serializer lo normaliza a None
    } else {
        // si no es null ni Blob, no lo enviamos (para no tocarlo)
        delete payload.avatar;
    }

    return payload;
};

function needsMultipart(body: UpsertUserBody) {
    return body.avatar instanceof Blob;
}

function toFormData(body: UpsertUserBody) {
    const fd = new FormData();

    // Campos “simples”
    if (body.username != null)     fd.append("username", String(body.username));
    if (body.email != null)        fd.append("email", String(body.email));
    if (body.role != null)         fd.append("role", String(body.role));
    if (body.first_name !== undefined && clean(body.first_name) !== undefined)
        fd.append("first_name", String(clean(body.first_name)));
    if (body.last_name !== undefined && clean(body.last_name) !== undefined)
        fd.append("last_name", String(clean(body.last_name)));
    if (body.password != null)     fd.append("password", String(body.password));
    if (body.fcm_token != null)    fd.append("fcm_token", String(body.fcm_token));
    if (body.is_active != null)    fd.append("is_active", body.is_active ? "true" : "false");

    // Archivo (nuevo)
    if (body.avatar instanceof Blob) {
        fd.append("avatar", body.avatar);
    }

    return fd;
}

/* =========================
   AUTH
   ========================= */

export type LoginResponse = {
    access: string;
    refresh: string;
    user: Pick<User, "id" | "username" | "email" | "role" | "is_active" | "must_change_password">;
};

export async function login(email: string, password: string): Promise<LoginResponse> {
    // backend: POST /auth/login
    return api.post<LoginResponse>("/auth/login", { email, password });
}

export async function me() {
    // backend: GET /users/me/
    return api.get<User>("/users/me/").then(normalizeUser);
}

export async function setMyFcmToken(fcm_token: string) {
    // backend: POST /users/me/fcm-token/
    return api.post<{ detail: string }>("/users/me/fcm-token/", { fcm_token });
}

export async function changeMyPassword(old_password: string, new_password: string) {
    // backend: POST /users/me/change-password/
    return api.post<{ detail: string }>("/users/me/change-password/", {
        old_password,
        new_password,
    });
}

/* =========================
   USERS CRUD (Admin)
   ========================= */

type Paginated<T> = { count: number; next: string | null; previous: string | null; results: T[] };

export async function listUsers(params: ListUsersParams = {}) {
    const page = Number(params.page ?? 1);
    const pageSize = Number(params.pageSize ?? 10);

    const qs = new URLSearchParams();

    // SearchFilter de DRF
    if (params.q) qs.set("search", params.q);

    // ---- PageNumberPagination (DRF) ----
    qs.set("page", String(page));
    qs.set("page_size", String(pageSize));

    // ---- LimitOffsetPagination (por compatibilidad) ----
    qs.set("limit", String(pageSize));
    qs.set("offset", String((page - 1) * pageSize));

    // evitar caches agresivos
    qs.set("_", String(Date.now()));

    const data = await api.get<Paginated<User> | User[]>(`/users/?${qs.toString()}`);

    // Detectar formato paginado por presencia de "results" y "count"
    const isPaginated = (v: any): v is Paginated<User> =>
        v && typeof v === "object" && "results" in v && "count" in v;

    if (isPaginated(data)) {
        return {
            items: (data.results ?? []).map(normalizeUser),
            total: Number(data.count ?? 0),
        };
    }

    // Fallback: array crudo → paginar en cliente
    const arr = data as User[];
    const total = arr.length;
    const start = (page - 1) * pageSize;
    const end = start + pageSize;
    const pageItems = arr.slice(start, end).map(normalizeUser);

    return { items: pageItems, total };
}

export async function getUser(id: User["id"]) {
    return api.get<User>(`/users/${id}/`).then(normalizeUser);
}

export async function createUser(
    body: Required<Pick<User, "username" | "email" | "role">> &
        Partial<Pick<User, "first_name" | "last_name" | "fcm_token" | "is_active">> & {
        password?: string;
        avatar?: File | Blob | null;
    }
) {
    // Si hay archivo => multipart
    if (needsMultipart(body)) {
        const fd = toFormData(body);
        const u = await api.post<User>("/users/", fd as any);
        return normalizeUser(u);
    }
    // JSON normal; si avatar === null, se manda avatar: ""
    const payload = toServerJson(body);
    const u = await api.post<User>("/users/", payload);
    return normalizeUser(u);
}

export async function updateUser(id: User["id"], body: UpsertUserBody, opts?: { partial?: boolean }) {
    const method = opts?.partial ? api.patch : api.put;

    // Caso 1: multipart cuando hay archivo nuevo
    if (needsMultipart(body)) {
        const fd = toFormData(body);
        const u = await method<User>(`/users/${id}/`, fd as any);
        return normalizeUser(u);
    }

    // Caso 2: JSON — incluir avatar: "" si quieres borrarlo (avatar === null)
    const payload = toServerJson(body);
    const u = await method<User>(`/users/${id}/`, payload);
    return normalizeUser(u);
}

export async function deleteUser(id: User["id"]) {
    await api.delete<void>(`/users/${id}/`);
    return { ok: true };
}

/** Admin: activar usuario */
export async function activateUser(id: User["id"]) {
    return api.post<{ detail: string }>(`/users/${id}/activate/`, {});
}

/** Admin: desactivar usuario */
export async function deactivateUser(id: User["id"]) {
    return api.post<{ detail: string }>(`/users/${id}/deactivate/`, {});
}

/**
 * Admin: asignar contraseña temporal y forzar cambio.
 * Backend: POST /users/:id/reset-password/  body: { temp_password }
 */
export async function resetUserPassword(id: User["id"], temp_password: string) {
    return api.post<{ detail: string }>(`/users/${id}/reset-password/`, {
        temp_password,
    });
}
