// src/services/avisos.ts
import { api } from "./api";
import type { Role } from "./users";

/* ========================
 * Tipos base
 * ======================== */
type DRFPage<T> = { count: number; next: string | null; previous: string | null; results: T[] };

const clean = (v?: string | null) => {
    const s = (v ?? "").toString().trim();
    return s.length ? s : undefined;
};

/* ========================
 * AVISOS (alineado con backend)
 * ======================== */
export type AvisoEstadoBackend = "DRAFT" | "SCHED" | "PUB" | "ARCH"; // backend real
export type AvisoEstadoFront = "BORR" | "PUB" | "ARCH";              // legacy front que mapeamos
export type AvisoPrioridad = "LOW" | "MED" | "HIGH";

export type Aviso = {
    id: number | string;

    titulo: string;
    mensaje?: string | null;          // ← backend
    prioridad: AvisoPrioridad;
    estado: AvisoEstadoBackend;       // ← backend

    vigente_desde?: string | null;    // ISO (datetime)
    vigente_hasta?: string | null;    // ISO (datetime)

    // segmentación (opcionales)
    bloques?: Array<number | string>;
    pisos?: Array<number | string>;
    unidades?: Array<number | string>;
    usuarios?: Array<number | string>;

    roles?: Role[];                   // ArrayField
    canales?: string[];               // ArrayField, ej: ["web","push"]

    // archivos
    adjunto?: string | null;          // URL absoluta (get)
    adjunto_url?: string | null;      // serializer extra

    // metadatos
    creado_por?: string | number;
    created_at?: string;
    updated_at?: string;
    // publicado_at es un alias anotado en el backend si decides exponerlo; no lo asumimos aquí
};

export type ListAvisosParams = {
    q?: string;
    page?: number;
    pageSize?: number;

    estado?: AvisoEstadoBackend;      // usa valores backend: "DRAFT" | "SCHED" | "PUB" | "ARCH"
    prioridad?: AvisoPrioridad;

    ordering?: string;                // "-prioridad,created_at" etc. (el backend permite created_at, vigente_desde)
};

const AVISOS_BASE = "/comunicacion/avisos/";

/* ========================
 * Helpers de mapeo
 * ======================== */
function mapEstadoFrontToBackend(e?: AvisoEstadoFront | AvisoEstadoBackend): AvisoEstadoBackend | undefined {
    if (!e) return undefined;
    if (e === "BORR") return "DRAFT";
    return e as AvisoEstadoBackend; // "PUB" o "ARCH" pasan; si vienes ya con "DRAFT"/"SCHED", también sirve
}

/* ========================
 * List / Get
 * ======================== */
export async function listAvisos(params: ListAvisosParams = {}) {
    const qs = new URLSearchParams();
    if (params.q) qs.set("search", params.q);

    if (params.page) qs.set("page", String(params.page));
    if (params.pageSize) qs.set("page_size", String(params.pageSize));

    if (params.estado) qs.set("estado", params.estado);
    if (params.prioridad) qs.set("prioridad", params.prioridad);

    if (params.ordering) qs.set("ordering", params.ordering);

    qs.set("_", String(Date.now()));

    const url = `${AVISOS_BASE}?${qs.toString()}`;
    const data = await api.get<DRFPage<Aviso> | Aviso[]>(url);
    if (Array.isArray(data)) return { items: data, total: data.length };
    return { items: data.results ?? [], total: Number(data.count ?? 0) };
}

export async function getAviso(id: Aviso["id"]) {
    return api.get<Aviso>(`${AVISOS_BASE}${id}/`);
}

/* ========================
 * Create / Update / Delete
 * ======================== */
export type UpsertAvisoBody = {
    titulo?: string;
    contenido?: string | null;         // alias front → mensaje
    prioridad?: AvisoPrioridad;
    estado?: AvisoEstadoFront | AvisoEstadoBackend;

    vigencia_inicio?: string | null;   // alias front → vigente_desde
    vigencia_fin?: string | null;      // alias front → vigente_hasta

    // segmentación
    bloque_ids?: Array<number | string>;
    piso_ids?: Array<number | string>;
    unidad_ids?: Array<number | string>;
    usuario_ids?: Array<number | string>; // opcional si segmentas por usuarios

    roles?: Role[];
    canales?: string[];

    // archivos
    adjunto?: File | Blob | null;
};

function needsMultipartAviso(body: UpsertAvisoBody) {
    return body.adjunto instanceof Blob;
}

/* Multipart: M2M/ArrayField con múltiples append(campo, valor). */
function toFormDataAviso(body: UpsertAvisoBody) {
    const fd = new FormData();

    if (body.titulo != null)          fd.append("titulo", String(body.titulo));
    if (clean(body.contenido))        fd.append("mensaje", String(clean(body.contenido))); // ← backend
    if (body.prioridad != null)       fd.append("prioridad", String(body.prioridad));
    if (body.estado != null)          fd.append("estado", mapEstadoFrontToBackend(body.estado)!);
    if (body.vigencia_inicio != null) fd.append("vigente_desde", String(body.vigencia_inicio)); // ← backend
    if (body.vigencia_fin != null)    fd.append("vigente_hasta",  String(body.vigencia_fin));    // ← backend

    if (body.roles)    for (const r of body.roles)    fd.append("roles", String(r));
    if (body.canales)  for (const c of body.canales)  fd.append("canales", String(c));

    if (body.bloque_ids) for (const id of body.bloque_ids) fd.append("bloques", String(id));
    if (body.piso_ids)   for (const id of body.piso_ids)   fd.append("pisos", String(id));
    if (body.unidad_ids) for (const id of body.unidad_ids) fd.append("unidades", String(id));
    if (body.usuario_ids)for (const id of body.usuario_ids)fd.append("usuarios", String(id));

    if (body.adjunto instanceof Blob) fd.append("adjunto", body.adjunto);
    if (body.adjunto === null)        fd.append("adjunto", ""); // borrar archivo

    return fd;
}

/* JSON: arrays como arrays. Quitamos blobs. */
function toJsonAviso(body: UpsertAvisoBody) {
    const payload: Record<string, any> = {};

    if (body.titulo !== undefined)          payload.titulo = body.titulo;
    if (body.contenido !== undefined)       payload.mensaje = clean(body.contenido);
    if (body.prioridad !== undefined)       payload.prioridad = body.prioridad;
    if (body.estado !== undefined)          payload.estado = mapEstadoFrontToBackend(body.estado);
    if (body.vigencia_inicio !== undefined) payload.vigente_desde = body.vigencia_inicio;
    if (body.vigencia_fin !== undefined)    payload.vigente_hasta  = body.vigencia_fin;

    if (body.roles !== undefined)           payload.roles = body.roles ?? [];
    if (body.canales !== undefined)         payload.canales = body.canales ?? [];

    if (body.bloque_ids !== undefined)      payload.bloques  = body.bloque_ids ?? [];
    if (body.piso_ids !== undefined)        payload.pisos    = body.piso_ids ?? [];
    if (body.unidad_ids !== undefined)      payload.unidades = body.unidad_ids ?? [];
    if (body.usuario_ids !== undefined)     payload.usuarios = body.usuario_ids ?? [];

    return payload;
}

export async function createAviso(body: UpsertAvisoBody) {
    if (needsMultipartAviso(body)) {
        const fd = toFormDataAviso(body);
        return api.post<Aviso>(AVISOS_BASE, fd as any);
    }
    const json = toJsonAviso(body);
    return api.post<Aviso>(AVISOS_BASE, json);
}

export async function updateAviso(id: Aviso["id"], body: UpsertAvisoBody, opts?: { partial?: boolean }) {
    const method = opts?.partial ? api.patch : api.put;

    if (needsMultipartAviso(body)) {
        const fd = toFormDataAviso(body);
        return method<Aviso>(`${AVISOS_BASE}${id}/`, fd as any);
    }
    const json = toJsonAviso(body);
    return method<Aviso>(`${AVISOS_BASE}${id}/`, json);
}

export async function deleteAviso(id: Aviso["id"]) {
    await api.delete<void>(`${AVISOS_BASE}${id}/`);
    return { ok: true };
}

/* ========================
 * Acciones
 * ======================== */
export async function publicarAviso(id: Aviso["id"]) {
    return api.post<{ detail: string }>(`${AVISOS_BASE}${id}/publicar/`, {});
}

export async function archivarAviso(id: Aviso["id"]) {
    return api.post<{ detail: string }>(`${AVISOS_BASE}${id}/archivar/`, {});
}

/* ========================
 * Helpers
 * ======================== */
export async function listAvisosVigentes(params: Partial<Pick<ListAvisosParams, "page" | "pageSize" | "ordering">> = {}) {
    // el filtro "vigente" lo haces en backend con /mis o con un filterset dedicado; aquí solo ordenamos
    const { items } = await listAvisos({ ...params, ordering: params.ordering ?? "-prioridad,-created_at" });
    return items;
}

export async function listAvisosLite() {
    // evita 'publicado_at' si no lo expones; usa created_at por defecto
    const { items } = await listAvisos({ ordering: "-prioridad,-created_at", pageSize: 200 });
    return items.map((a) => ({ id: a.id, label: a.titulo }));
}
