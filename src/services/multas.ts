// src/services/multas.ts
import { api } from "./api";

/* ========================
 * Tipos / helpers
 * ======================== */
type DRFPage<T> = { count: number; next: string | null; previous: string | null; results: T[] };

export type TipoMulta = {
    id: number;
    nombre: string;
    descripcion?: string;
    monto_fijo: string | number;               // DRF puede devolver string
    porcentaje_sobre_expensa: string | number; // idem
    activo: boolean;
};

export type CuotaItem = {
    id: number;
    cuota: number;
    tipo: "EXPENSA" | "MULTA" | "AJUSTE";
    concepto: string;
    monto: string; // DRF -> string
    tipo_multa?: number | null;
    tipo_multa_detalle?: TipoMulta | null;
    created_at: string;
};

export type Cuota = {
    id: number;
    items: CuotaItem[];
    // ... (usa tu tipo real de Cuota si ya lo tienes)
};

const BASE = "/finanzas";
const TIPOS_BASE = `${BASE}/multas/`;
const CUOTAS_BASE = `${BASE}/cuotas/`;

/* ========================
 * Listado / detalle (TipoMulta)
 * ======================== */
export type ListTiposMultaParams = {
    search?: string;
    ordering?: "nombre" | "-nombre" | "monto_fijo" | "-monto_fijo" | "porcentaje_sobre_expensa" | "-porcentaje_sobre_expensa" | "activo" | "-activo";
    page?: number;
    pageSize?: number;
    activo?: "true" | "false";
};

export async function listTiposMulta(params: ListTiposMultaParams = {}) {
    const qs = new URLSearchParams();
    if (params.search) qs.set("search", params.search);
    if (params.ordering) qs.set("ordering", params.ordering);
    if (params.page) qs.set("page", String(params.page));
    if (params.pageSize) qs.set("page_size", String(params.pageSize));
    if (params.activo) qs.set("activo", params.activo);
    const url = `${TIPOS_BASE}?${qs.toString()}`;

    const data = await api.get<DRFPage<TipoMulta> | TipoMulta[]>(url);
    if (Array.isArray(data)) return { items: data, total: data.length };
    return { items: data.results ?? [], total: Number(data.count ?? 0) };
}

export function getTipoMulta(id: number) {
    return api.get<TipoMulta>(`${TIPOS_BASE}${id}/`);
}

/* ========================
 * Crear / actualizar / eliminar (TipoMulta)
 * ======================== */
export type UpsertTipoMultaBody = Partial<Pick<TipoMulta, "nombre" | "descripcion" | "monto_fijo" | "porcentaje_sobre_expensa" | "activo">>;

export function createTipoMulta(body: UpsertTipoMultaBody) {
    return api.post<TipoMulta>(TIPOS_BASE, body);
}

export function updateTipoMulta(id: number, body: UpsertTipoMultaBody, opts?: { partial?: boolean }) {
    const method = opts?.partial ? api.patch : api.put;
    return method<TipoMulta>(`${TIPOS_BASE}${id}/`, body);
}

export async function deleteTipoMulta(id: number) {
    await api.delete<void>(`${TIPOS_BASE}${id}/`);
    return { ok: true };
}

/* ========================
 * Aplicar multa a una cuota
 * (usa tu endpoint: POST /finanzas/cuotas/:id/aplicar-multa/)
 * Body esperado por tu serializer: { tipo_multa, concepto? }
 * ======================== */
export type AplicarMultaBody = {
    tipo_multa: number;      // PK del TipoMulta
    concepto?: string;       // “motivo” visible en el item
};

export function aplicarMultaACuota(cuotaId: number, body: AplicarMultaBody) {
    return api.post<CuotaItem>(`${CUOTAS_BASE}${cuotaId}/aplicar-multa/`, body);
}

/* ========================
 * Utilidades de lectura
 * ======================== */
export function soloMultasDeCuota(cuota: Cuota): CuotaItem[] {
    return (cuota.items ?? []).filter((it) => it.tipo === "MULTA");
}

export function totalMultas(cuota: Cuota): number {
    return soloMultasDeCuota(cuota)
        .map((it) => parseFloat(String(it.monto)) || 0)
        .reduce((a, b) => a + b, 0);
}
