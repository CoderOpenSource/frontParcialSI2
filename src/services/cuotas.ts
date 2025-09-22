// src/services/cuotas.ts
import { api } from "./api";

type DRFPage<T> = { count: number; next: string | null; previous: string | null; results: T[] };

// Reusa tus tipos si quieres importarlos de multas.ts
export type CuotaItem = {
    id: number;
    cuota: number;
    tipo: "EXPENSA" | "MULTA" | "AJUSTE";
    concepto: string;
    monto: string;
    tipo_multa?: number | null;
    created_at: string;
};

export type Cuota = {
    id: number;
    unidad: number;
    piso: number;
    bloque: number;
    periodo: string;         // YYYY-MM-01
    vencimiento: string;
    estado: "PEND" | "PAG" | "CANC";
    monto_total: string;
    monto_pagado_acum: string;
    saldo: string;
    en_mora: boolean;
    unidad_label?: string | null; // "Torre A · PB · 12"
    bloque_nombre?: string | null;
    piso_nombre?: string | null;
    unidad_numero?: string | null;
    items: CuotaItem[];
    created_at: string;
};

const BASE = "/finanzas/cuotas/";

// Params acordes a tu CuotaFilter (ajusta nombres si difieren)
export type ListCuotasParams = {
    search?: string;                 // requiere SearchFilter backend (ver tweak abajo)
    estado?: "PEND" | "PAG" | "CANC";
    unidad?: number;
    bloque?: number;
    piso?: number;
    periodo_year?: number;           // si tu filtro lo soporta
    periodo_month?: number;          // si tu filtro lo soporta
    vencimiento_from?: string;       // YYYY-MM-DD
    vencimiento_to?: string;         // YYYY-MM-DD
    mis?: "true" | "false";
    ordering?: "periodo" | "-periodo" | "vencimiento" | "-vencimiento" | "saldo" | "-saldo";
    page?: number;
    pageSize?: number;
};

export async function listCuotas(params: ListCuotasParams = {}) {
    const qs = new URLSearchParams();
    if (params.search) qs.set("search", params.search);
    if (params.estado) qs.set("estado", params.estado);
    if (params.unidad) qs.set("unidad", String(params.unidad));
    if (params.piso) qs.set("piso", String(params.piso));
    if (params.bloque) qs.set("bloque", String(params.bloque));
    if (params.periodo_year) qs.set("periodo_year", String(params.periodo_year));
    if (params.periodo_month) qs.set("periodo_month", String(params.periodo_month));
    if (params.vencimiento_from) qs.set("vencimiento_from", params.vencimiento_from);
    if (params.vencimiento_to) qs.set("vencimiento_to", params.vencimiento_to);
    if (params.mis) qs.set("mis", params.mis);
    if (params.ordering) qs.set("ordering", params.ordering);
    if (params.page) qs.set("page", String(params.page));
    if (params.pageSize) qs.set("page_size", String(params.pageSize));

    const url = `${BASE}?${qs.toString()}`;
    const data = await api.get<DRFPage<Cuota> | Cuota[]>(url);
    if (Array.isArray(data)) return { items: data, total: data.length };
    return { items: data.results ?? [], total: Number(data.count ?? 0) };
}

export function getCuota(id: number) {
    return api.get<Cuota>(`${BASE}${id}/`);
}
