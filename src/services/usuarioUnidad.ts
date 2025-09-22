// services/usuarioUnidad.ts
import { api } from "./api";

/* =========================================
 * Tipos y utilidades
 * ========================================= */

type DRFPage<T> = { count: number; next: string | null; previous: string | null; results: T[] };

export type RolEnUnidad = "PROP" | "INQ" | "HAB" | "AUT";
export type EstadoAsignacion = "ACT" | "INA";

export const ROL_EN_UNIDAD_LABEL: Record<RolEnUnidad, string> = {
    PROP: "Propietario",
    INQ:  "Inquilino",
    HAB:  "Habitante",
    AUT:  "Autorizado",
};

export const ESTADO_ASIG_LABEL: Record<EstadoAsignacion, string> = {
    ACT: "Activo",
    INA: "Inactivo",
};

const clean = (v?: string | null) => {
    const s = (v ?? "").toString().trim();
    return s.length ? s : undefined;
};

const dateOrNull = (v?: string | Date | null) => {
    if (v == null || v === "") return null;
    if (v instanceof Date) return v.toISOString().slice(0, 10); // YYYY-MM-DD
    // Acepta 'YYYY-MM-DD' o ISO -> recorta a YYYY-MM-DD
    const s = String(v);
    return s.length >= 10 ? s.slice(0, 10) : s;
};

/* =========================================
 * Modelo
 * ========================================= */

export type UsuarioUnidad = {
    id: number | string;

    user: number | string;
    user_username?: string;

    unidad: number | string;
    unidad_numero?: string;
    piso_nombre?: string;
    bloque_nombre?: string;

    rol_en_unidad: RolEnUnidad;
    rol_en_unidad_display?: string;

    estado: EstadoAsignacion;
    estado_display?: string;

    fecha_inicio?: string | null;  // 'YYYY-MM-DD'
    fecha_fin?: string | null;     // 'YYYY-MM-DD'

    es_principal: boolean;
    observacion?: string | null;

    created_at?: string;
    updated_at?: string;
};

export type ListUsuarioUnidadParams = {
    q?: string;
    page?: number;
    pageSize?: number;

    user?: number | string;
    unidad?: number | string;
    rol_en_unidad?: RolEnUnidad;
    estado?: EstadoAsignacion;
    es_principal?: boolean;

    ordering?: string; // "created_at" | "-created_at" | etc.
};

const BASE = "/estructura/usuario-unidades/";

/* =========================================
 * Normalización / payload
 * ========================================= */

const normalize = (x: UsuarioUnidad): UsuarioUnidad => ({ ...x });

export type UpsertUsuarioUnidadBody = Partial<
    Pick<
        UsuarioUnidad,
        | "user"
        | "unidad"
        | "rol_en_unidad"
        | "estado"
        | "fecha_inicio"
        | "fecha_fin"
        | "es_principal"
        | "observacion"
    >
>;

function toJson(body: UpsertUsuarioUnidadBody) {
    const json: Record<string, any> = { ...body };

    if ("observacion" in json) json.observacion = clean(json.observacion);

    if ("fecha_inicio" in json) json.fecha_inicio = dateOrNull(json.fecha_inicio as any);
    if ("fecha_fin" in json) json.fecha_fin = dateOrNull(json.fecha_fin as any);

    return json;
}

/* =========================================
 * CRUD
 * ========================================= */

export async function listUsuarioUnidades(params: ListUsuarioUnidadParams = {}) {
    const qs = new URLSearchParams();
    if (params.q) qs.set("search", params.q);
    if (params.page) qs.set("page", String(params.page));
    if (params.pageSize) qs.set("page_size", String(params.pageSize));

    if (params.user != null) qs.set("user", String(params.user));
    if (params.unidad != null) qs.set("unidad", String(params.unidad));
    if (params.rol_en_unidad) qs.set("rol_en_unidad", params.rol_en_unidad);
    if (params.estado) qs.set("estado", params.estado);
    if (typeof params.es_principal === "boolean") qs.set("es_principal", params.es_principal ? "true" : "false");

    if (params.ordering) qs.set("ordering", params.ordering);

    qs.set("_", String(Date.now()));

    const url = `${BASE}?${qs.toString()}`;
    const data = await api.get<DRFPage<UsuarioUnidad> | UsuarioUnidad[]>(url);
    if (Array.isArray(data)) return { items: data.map(normalize), total: data.length };
    return { items: (data.results ?? []).map(normalize), total: Number(data.count ?? 0) };
}

export async function getUsuarioUnidad(id: UsuarioUnidad["id"]) {
    const u = await api.get<UsuarioUnidad>(`${BASE}${id}/`);
    return normalize(u);
}

export async function createUsuarioUnidad(body: UpsertUsuarioUnidadBody) {
    const json = toJson(body);
    const u = await api.post<UsuarioUnidad>(BASE, json as any);
    return normalize(u);
}

export async function updateUsuarioUnidad(
    id: UsuarioUnidad["id"],
    body: UpsertUsuarioUnidadBody,
    opts?: { partial?: boolean }
) {
    const method = opts?.partial ? api.patch : api.put;
    const json = toJson(body);
    const u = await method<UsuarioUnidad>(`${BASE}${id}/`, json as any);
    return normalize(u);
}

export async function deleteUsuarioUnidad(id: UsuarioUnidad["id"]) {
    await api.delete<void>(`${BASE}${id}/`);
    return { ok: true };
}

/* =========================================
 * Helpers de conveniencia
 * ========================================= */

/** Lista solo asignaciones ACTIVAS de un usuario. */
export async function listAsignacionesActivasDeUsuario(userId: number | string) {
    return listUsuarioUnidades({ user: userId, estado: "ACT", pageSize: 200, ordering: "-es_principal,-created_at" });
}

/** Obtiene la asignación principal ACTIVA de un usuario (si existe). */
export async function getAsignacionPrincipal(userId: number | string) {
    const { items } = await listUsuarioUnidades({ user: userId, estado: "ACT", es_principal: true, pageSize: 1 });
    return items[0] ?? null;
}

/** Marca una asignación como principal (requiere que esté ACT). */
export async function setAsignacionPrincipal(id: UsuarioUnidad["id"], es_principal = true) {
    return updateUsuarioUnidad(id, { es_principal, estado: "ACT" }, { partial: true });
}

/** Da de baja una asignación (estado=INA) y opcionalmente setea fecha_fin (por defecto hoy). */
export async function darDeBajaAsignacion(
    id: UsuarioUnidad["id"],
    fecha_fin: string | Date = new Date()
) {
    return updateUsuarioUnidad(id, { estado: "INA", es_principal: false, fecha_fin }, { partial: true });
}

/** Alta rápida: crea asignación ACTIVA con rol y fechas opcionales. */
export async function altaRapida({
                                     user,
                                     unidad,
                                     rol_en_unidad = "HAB",
                                     fecha_inicio,
                                     es_principal = false,
                                     observacion,
                                 }: {
    user: number | string;
    unidad: number | string;
    rol_en_unidad?: RolEnUnidad;
    fecha_inicio?: string | Date | null;
    es_principal?: boolean;
    observacion?: string | null;
}) {
    return createUsuarioUnidad({
        user,
        unidad,
        rol_en_unidad,
        estado: "ACT",
        fecha_inicio: fecha_inicio ?? new Date(),
        es_principal,
        observacion,
    });
}
