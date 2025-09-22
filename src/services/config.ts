// services/config.ts
import { api } from "./api";

/* =========================
   Tipos / Constantes
   ========================= */

export type Alcance = "GLOBAL" | "BLOQUE" | "UNIDAD";
export type Periodicidad = "MENSUAL";

/** Para Decimals devueltos por DRF */
export type DecimalString = string;

export type ConfiguracionExpensa = {
    id: number;
    alcance: Alcance;
    bloque: number | null; // id del bloque (FK simple del serializer)
    unidad: number | null; // id de la unidad (FK simple del serializer)

    nombre: string;
    periodicidad: Periodicidad;

    monto_base: DecimalString;      // DecimalField -> string
    dia_vencimiento: number;
    dias_gracia: number;
    recargo_mora_pct: DecimalString;   // %
    recargo_mora_fijo: DecimalString;  // Bs

    activo: boolean;
    created_at: string;
    updated_at: string;
};

type DRFPage<T> = {
    count: number;
    next: string | null;
    previous: string | null;
    results: T[];
};

export type ListConfigParams = {
    q?: string;            // search por nombre
    ordering?: "-created_at" | "created_at" | "-updated_at" | "updated_at" | "-monto_base" | "monto_base" | "-dia_vencimiento" | "dia_vencimiento";
    page?: number;
    pageSize?: number;     // por defecto 10 en backend; puedes sobreescribir
};

/* =========================
   Helpers
   ========================= */

const normalizeConfig = (c: ConfiguracionExpensa): ConfiguracionExpensa => ({
    ...c,
});

const clean = (v?: string | null) => {
    const s = (v ?? "").trim();
    return s.length ? s : undefined;
};

/* =========================
   Body / Transform
   ========================= */

export type UpsertConfigBody = Partial<
    Pick<
        ConfiguracionExpensa,
        | "alcance"
        | "bloque"
        | "unidad"
        | "nombre"
        | "periodicidad"
        | "monto_base"
        | "dia_vencimiento"
        | "dias_gracia"
        | "recargo_mora_pct"
        | "recargo_mora_fijo"
        | "activo"
    >
>;

/** Limpia strings y quita nulos innecesarios */
function toServerJson(body: UpsertConfigBody) {
    const payload: Record<string, any> = { ...body };

    if (payload.nombre !== undefined) payload.nombre = clean(payload.nombre);
    if (payload.periodicidad !== undefined) payload.periodicidad = payload.periodicidad || "MENSUAL";

    // Si setean alcance=BLOQUE/UNIDAD exige FK; si es GLOBAL, quita las FKs para evitar validaciones
    if (payload.alcance === "GLOBAL") {
        delete payload.bloque;
        delete payload.unidad;
    }

    return payload;
}

/* =========================
   CRUD
   ========================= */

export async function listConfigs(params: ListConfigParams = {}) {
    const qs = new URLSearchParams();
    if (params.q) qs.set("search", params.q);
    if (params.ordering) qs.set("ordering", params.ordering);
    if (params.page) qs.set("page", String(params.page));
    if (params.pageSize) qs.set("page_size", String(params.pageSize));
    qs.set("_", String(Date.now()));

    const data = await api.get<DRFPage<ConfiguracionExpensa> | ConfiguracionExpensa[]>(`/finanzas/config/?${qs.toString()}`);
    if (Array.isArray(data)) {
        return { items: data.map(normalizeConfig), total: data.length };
    }
    return { items: (data.results ?? []).map(normalizeConfig), total: data.count ?? 0 };
}

export async function getConfig(id: number) {
    return api.get<ConfiguracionExpensa>(`/finanzas/config/${id}/`).then(normalizeConfig);
}

export async function createConfig(body: Required<Pick<ConfiguracionExpensa, "alcance" | "nombre" | "monto_base">> & UpsertConfigBody) {
    const payload = toServerJson(body);
    const c = await api.post<ConfiguracionExpensa>("/finanzas/config/", payload);
    return normalizeConfig(c);
}

export async function updateConfig(id: number, body: UpsertConfigBody, opts?: { partial?: boolean }) {
    const method = opts?.partial ? api.patch : api.put;
    const payload = toServerJson(body);
    const c = await method<ConfiguracionExpensa>(`/finanzas/config/${id}/`, payload);
    return normalizeConfig(c);
}

export async function deleteConfig(id: number) {
    await api.delete<void>(`/finanzas/config/${id}/`);
    return { ok: true };
}

/** Helper para activar/desactivar sin tocar otros campos */
export async function setConfigActive(id: number, activo: boolean) {
    const c = await api.patch<ConfiguracionExpensa>(`/finanzas/config/${id}/`, { activo });
    return normalizeConfig(c);
}

/* =========================
   Utils de presentación
   ========================= */

export function alcanceLabel(a: Alcance): string {
    switch (a) {
        case "GLOBAL": return "Global";
        case "BLOQUE": return "Por bloque";
        case "UNIDAD": return "Por unidad";
    }
}

export function periodicidadLabel(p: Periodicidad): string {
    return p === "MENSUAL" ? "Mensual" : p;
}
