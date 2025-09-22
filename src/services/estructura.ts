// services/estructura.ts
import { api } from "./api";

/* =========================================
 * Tipos base
 * ========================================= */
type DRFPage<T> = { count: number; next: string | null; previous: string | null; results: T[] };

const clean = (v?: string | null) => {
    const s = (v ?? "").toString().trim();
    return s.length ? s : undefined;
};

/* =========================================
 * BLOQUES
 * ========================================= */
export type Bloque = {
    id: number | string;
    nombre: string;
    descripcion?: string | null;
    cover?: string | null;        // URL absoluta desde el backend
    pisos_count?: number;
};

export type ListBloquesParams = {
    q?: string;
    page?: number;
    pageSize?: number;
    nombre?: string;
    ordering?: string;            // "nombre" | "-nombre" | etc.
};

const BLOQUES_BASE = "/estructura/bloques/";

export async function listBloques(params: ListBloquesParams = {}) {
    const qs = new URLSearchParams();
    if (params.q) qs.set("search", params.q);
    if (params.page) qs.set("page", String(params.page));
    if (params.pageSize) qs.set("page_size", String(params.pageSize));
    if (params.nombre) qs.set("nombre__icontains", params.nombre);
    if (params.ordering) qs.set("ordering", params.ordering);
    qs.set("_", String(Date.now()));

    const url = `${BLOQUES_BASE}?${qs.toString()}`;
    const data = await api.get<DRFPage<Bloque> | Bloque[]>(url);
    if (Array.isArray(data)) return { items: data, total: data.length };
    return { items: data.results ?? [], total: Number(data.count ?? 0) };
}

export async function getBloque(id: Bloque["id"]) {
    return api.get<Bloque>(`${BLOQUES_BASE}${id}/`);
}

export type UpsertBloqueBody = Partial<Pick<Bloque, "nombre" | "descripcion">> & {
    cover?: File | Blob | null;   // si se adjunta archivo => multipart
};

function needsMultipartBloque(body: UpsertBloqueBody) {
    return body.cover instanceof Blob;
}

function toFormDataBloque(body: UpsertBloqueBody) {
    const fd = new FormData();
    if (body.nombre != null) fd.append("nombre", String(body.nombre));
    if (clean(body.descripcion)) fd.append("descripcion", String(clean(body.descripcion)));
    if (body.cover instanceof Blob) fd.append("cover", body.cover);
    return fd;
}

export async function createBloque(body: UpsertBloqueBody) {
    if (needsMultipartBloque(body)) {
        const fd = toFormDataBloque(body);
        return api.post<Bloque>(BLOQUES_BASE, fd);
    }
    const { cover, ...rest } = body;
    const json = { ...rest, descripcion: clean(rest.descripcion) };
    return api.post<Bloque>(BLOQUES_BASE, json as any);
}

export async function updateBloque(id: Bloque["id"], body: UpsertBloqueBody, opts?: { partial?: boolean }) {
    const method = opts?.partial ? api.patch : api.put;
    if (needsMultipartBloque(body)) {
        const fd = toFormDataBloque(body);
        return method<Bloque>(`${BLOQUES_BASE}${id}/`, fd as any);
    }
    const { cover, ...rest } = body;
    const json = { ...rest, descripcion: clean(rest.descripcion) };
    return method<Bloque>(`${BLOQUES_BASE}${id}/`, json as any);
}

export async function deleteBloque(id: Bloque["id"]) {
    await api.delete<void>(`${BLOQUES_BASE}${id}/`);
    return { ok: true };
}

export async function listBloquesLite() {
    const { items } = await listBloques({ ordering: "nombre", pageSize: 200 });
    return items.map((b) => ({ id: b.id, label: b.nombre }));
}

/* =========================================
 * PISOS
 * ========================================= */
export type Piso = {
    id: number | string;
    bloque: number | string;
    bloque_nombre?: string;
    nivel: number;
    nombre: string;
    uso?: string | null;
    descripcion?: string | null;
    cover?: string | null;         // URL absoluta
    unidades_count?: number;
};

export type ListPisosParams = {
    q?: string;
    page?: number;
    pageSize?: number;
    bloque?: number | string;
    nivelEq?: number;
    nivelFrom?: number;
    nivelTo?: number;
    nombre?: string;
    ordering?: string;             // "bloque,nivel" | "-nivel" | etc.
};

const PISOS_BASE = "/estructura/pisos/";

export async function listPisos(params: ListPisosParams = {}) {
    const qs = new URLSearchParams();
    if (params.q) qs.set("search", params.q);
    if (params.page) qs.set("page", String(params.page));
    if (params.pageSize) qs.set("page_size", String(params.pageSize));
    if (params.bloque != null) qs.set("bloque", String(params.bloque));
    if (params.nivelEq != null) qs.set("nivel", String(params.nivelEq));
    if (params.nivelFrom != null) qs.set("nivel__gte", String(params.nivelFrom));
    if (params.nivelTo != null) qs.set("nivel__lte", String(params.nivelTo));
    if (params.nombre) qs.set("nombre__icontains", params.nombre);
    if (params.ordering) qs.set("ordering", params.ordering);
    qs.set("_", String(Date.now()));

    const url = `${PISOS_BASE}?${qs.toString()}`;
    const data = await api.get<DRFPage<Piso> | Piso[]>(url);
    if (Array.isArray(data)) return { items: data, total: data.length };
    return { items: data.results ?? [], total: Number(data.count ?? 0) };
}

export async function getPiso(id: Piso["id"]) {
    return api.get<Piso>(`${PISOS_BASE}${id}/`);
}

export type UpsertPisoBody = Partial<Pick<Piso, "bloque" | "nivel" | "nombre" | "uso" | "descripcion">> & {
    cover?: File | Blob | null;
};

function needsMultipartPiso(body: UpsertPisoBody) {
    return body.cover instanceof Blob;
}

function toFormDataPiso(body: UpsertPisoBody) {
    const fd = new FormData();
    if (body.bloque != null) fd.append("bloque", String(body.bloque));
    if (body.nivel != null) fd.append("nivel", String(body.nivel));
    if (body.nombre != null) fd.append("nombre", String(body.nombre));
    if (clean(body.uso)) fd.append("uso", String(clean(body.uso)));
    if (clean(body.descripcion)) fd.append("descripcion", String(clean(body.descripcion)));
    if (body.cover instanceof Blob) fd.append("cover", body.cover);
    return fd;
}

export async function createPiso(body: UpsertPisoBody) {
    if (needsMultipartPiso(body)) {
        const fd = toFormDataPiso(body);
        return api.post<Piso>(PISOS_BASE, fd);
    }
    const { cover, ...rest } = body;
    const json = { ...rest, uso: clean(rest.uso), descripcion: clean(rest.descripcion) };
    return api.post<Piso>(PISOS_BASE, json as any);
}

export async function updatePiso(id: Piso["id"], body: UpsertPisoBody, opts?: { partial?: boolean }) {
    const method = opts?.partial ? api.patch : api.put;
    if (needsMultipartPiso(body)) {
        const fd = toFormDataPiso(body);
        return method<Piso>(`${PISOS_BASE}${id}/`, fd as any);
    }
    const { cover, ...rest } = body;
    const json = { ...rest, uso: clean(rest.uso), descripcion: clean(rest.descripcion) };
    return method<Piso>(`${PISOS_BASE}${id}/`, json as any);
}

export async function deletePiso(id: Piso["id"]) {
    await api.delete<void>(`${PISOS_BASE}${id}/`);
    return { ok: true };
}

export async function listPisosByBloqueLite(bloqueId: number | string) {
    const { items } = await listPisos({ bloque: bloqueId, ordering: "nivel", pageSize: 300 });
    return items.map((p) => ({ id: p.id, label: `${p.nombre} (nivel ${p.nivel})` }));
}

/* =========================================
 * UNIDADES
 * ========================================= */
export type UnidadEstado = "DISP" | "OCUP" | "MANT";

export type UnidadFoto = {
    id: number | string;
    unidad: number | string;
    image?: string | null;     // URL absoluta
    caption?: string | null;
    orden: number;
};

export type Unidad = {
    id: number | string;
    piso: number | string;
    piso_nombre?: string;
    bloque_id?: number;
    bloque_nombre?: string;
    numero: string;
    puerta?: string | null;
    estado: UnidadEstado;
    area_m2?: number | null;
    dormitorios?: number | null;
    banos?: number | null;
    cover?: string | null;     // URL absoluta
    fotos?: UnidadFoto[];      // solo lectura embebida
};

export type ListUnidadesParams = {
    q?: string;
    page?: number;
    pageSize?: number;

    piso?: number | string;
    estado?: UnidadEstado;

    dormitoriosEq?: number;
    dormitoriosMin?: number;
    dormitoriosMax?: number;

    banosEq?: number;
    banosMin?: number;
    banosMax?: number;

    ordering?: string;         // "piso,numero" | etc.
};

const UNIDADES_BASE = "/estructura/unidades/";

export async function listUnidades(params: ListUnidadesParams = {}) {
    const qs = new URLSearchParams();
    if (params.q) qs.set("search", params.q);
    if (params.page) qs.set("page", String(params.page));
    if (params.pageSize) qs.set("page_size", String(params.pageSize));

    if (params.piso != null) qs.set("piso", String(params.piso));
    if (params.estado) qs.set("estado", params.estado);

    if (params.dormitoriosEq != null) qs.set("dormitorios", String(params.dormitoriosEq));
    if (params.dormitoriosMin != null) qs.set("dormitorios__gte", String(params.dormitoriosMin));
    if (params.dormitoriosMax != null) qs.set("dormitorios__lte", String(params.dormitoriosMax));

    if (params.banosEq != null) qs.set("banos", String(params.banosEq));
    if (params.banosMin != null) qs.set("banos__gte", String(params.banosMin));
    if (params.banosMax != null) qs.set("banos__lte", String(params.banosMax));

    if (params.ordering) qs.set("ordering", params.ordering);

    qs.set("_", String(Date.now()));

    const url = `${UNIDADES_BASE}?${qs.toString()}`;
    const data = await api.get<DRFPage<Unidad> | Unidad[]>(url);
    if (Array.isArray(data)) return { items: data, total: data.length };
    return { items: data.results ?? [], total: Number(data.count ?? 0) };
}

export async function getUnidad(id: Unidad["id"]) {
    return api.get<Unidad>(`${UNIDADES_BASE}${id}/`);
}

export type UpsertUnidadBody = Partial<
    Pick<
        Unidad,
        | "piso"
        | "numero"
        | "puerta"
        | "estado"
        | "area_m2"
        | "dormitorios"
        | "banos"
    >
> & {
    cover?: File | Blob | null;
};

function needsMultipartUnidad(body: UpsertUnidadBody) {
    return body.cover instanceof Blob;
}

function toFormDataUnidad(body: UpsertUnidadBody) {
    const fd = new FormData();
    if (body.piso != null) fd.append("piso", String(body.piso));
    if (body.numero != null) fd.append("numero", String(body.numero));
    if (clean(body.puerta)) fd.append("puerta", String(clean(body.puerta)));
    if (body.estado != null) fd.append("estado", String(body.estado));
    if (body.area_m2 != null) fd.append("area_m2", String(body.area_m2));
    if (body.dormitorios != null) fd.append("dormitorios", String(body.dormitorios));
    if (body.banos != null) fd.append("banos", String(body.banos));
    if (body.cover instanceof Blob) fd.append("cover", body.cover);
    return fd;
}

export async function createUnidad(body: UpsertUnidadBody) {
    if (needsMultipartUnidad(body)) {
        const fd = toFormDataUnidad(body);
        return api.post<Unidad>(UNIDADES_BASE, fd);
    }
    const { cover, ...rest } = body;
    const json = {
        ...rest,
        puerta: clean(rest.puerta),
    };
    return api.post<Unidad>(UNIDADES_BASE, json as any);
}

export async function updateUnidad(id: Unidad["id"], body: UpsertUnidadBody, opts?: { partial?: boolean }) {
    const method = opts?.partial ? api.patch : api.put;
    if (needsMultipartUnidad(body)) {
        const fd = toFormDataUnidad(body);
        return method<Unidad>(`${UNIDADES_BASE}${id}/`, fd as any);
    }
    const { cover, ...rest } = body;
    const json = {
        ...rest,
        puerta: clean(rest.puerta),
    };
    return method<Unidad>(`${UNIDADES_BASE}${id}/`, json as any);
}

export async function deleteUnidad(id: Unidad["id"]) {
    await api.delete<void>(`${UNIDADES_BASE}${id}/`);
    return { ok: true };
}

export async function listUnidadesLite(params: Partial<Pick<ListUnidadesParams, "piso" | "estado">> = {}) {
    const { items } = await listUnidades({ ...params, ordering: "piso,numero", pageSize: 300 });
    return items.map((u) => ({ id: u.id, label: `${u.numero} — ${u.piso_nombre ?? "Piso"}` }));
}

/* =========================================
 * FOTOS DE UNIDAD
 * ========================================= */
const FOTOS_BASE = "/estructura/unidad-fotos/";

export type ListUnidadFotosParams = {
    q?: string;
    page?: number;
    pageSize?: number;
    unidad?: number | string;
    ordering?: string; // "orden" | "-orden"
};

export async function listUnidadFotos(params: ListUnidadFotosParams = {}) {
    const qs = new URLSearchParams();
    if (params.q) qs.set("search", params.q);
    if (params.page) qs.set("page", String(params.page));
    if (params.pageSize) qs.set("page_size", String(params.pageSize));
    if (params.unidad != null) qs.set("unidad", String(params.unidad));
    if (params.ordering) qs.set("ordering", params.ordering);
    qs.set("_", String(Date.now()));

    const url = `${FOTOS_BASE}?${qs.toString()}`;
    const data = await api.get<DRFPage<UnidadFoto> | UnidadFoto[]>(url);
    if (Array.isArray(data)) return { items: data, total: data.length };
    return { items: data.results ?? [], total: Number(data.count ?? 0) };
}

export async function getUnidadFoto(id: UnidadFoto["id"]) {
    return api.get<UnidadFoto>(`${FOTOS_BASE}${id}/`);
}

export type UpsertUnidadFotoBody = Partial<Pick<UnidadFoto, "unidad" | "caption" | "orden">> & {
    image?: File | Blob | null;
};

function needsMultipartUnidadFoto(body: UpsertUnidadFotoBody) {
    return body.image instanceof Blob;
}

function toFormDataUnidadFoto(body: UpsertUnidadFotoBody) {
    const fd = new FormData();
    if (body.unidad != null) fd.append("unidad", String(body.unidad));
    if (clean(body.caption)) fd.append("caption", String(clean(body.caption)));
    if (body.orden != null) fd.append("orden", String(body.orden));
    if (body.image instanceof Blob) fd.append("image", body.image);
    return fd;
}

export async function createUnidadFoto(body: UpsertUnidadFotoBody) {
    if (needsMultipartUnidadFoto(body)) {
        const fd = toFormDataUnidadFoto(body);
        return api.post<UnidadFoto>(FOTOS_BASE, fd);
    }
    const { image, ...rest } = body;
    const json = { ...rest, caption: clean(rest.caption) };
    return api.post<UnidadFoto>(FOTOS_BASE, json as any);
}

export async function updateUnidadFoto(id: UnidadFoto["id"], body: UpsertUnidadFotoBody, opts?: { partial?: boolean }) {
    const method = opts?.partial ? api.patch : api.put;
    if (needsMultipartUnidadFoto(body)) {
        const fd = toFormDataUnidadFoto(body);
        return method<UnidadFoto>(`${FOTOS_BASE}${id}/`, fd as any);
    }
    const { image, ...rest } = body;
    const json = { ...rest, caption: clean(rest.caption) };
    return method<UnidadFoto>(`${FOTOS_BASE}${id}/`, json as any);
}

export async function deleteUnidadFoto(id: UnidadFoto["id"]) {
    await api.delete<void>(`${FOTOS_BASE}${id}/`);
    return { ok: true };
}

/* =========================================
 * Helpers de conveniencia para selects
 * ========================================= */
export async function buildUnidadLabel(u: Unidad) {
    const b = u.bloque_nombre ? `${u.bloque_nombre} · ` : "";
    const p = u.piso_nombre ? `${u.piso_nombre} · ` : "";
    return `${b}${p}${u.numero}`;
}
