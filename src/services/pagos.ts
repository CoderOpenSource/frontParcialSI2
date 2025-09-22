// services/finanzas/pagos.ts
import { api } from "./api";

/* =========================
   Tipos / Constantes
   ========================= */

export type MetodoPago = "EFECTIVO" | "QR" | "TARJETA" | "TRANSFER";
export type EstadoPago  = "REG" | "CONC" | "RECH" | "ANUL";

export type Pago = {
    id: number | string;

    // relaciones
    cuota: number | string;
    pagador: number | string;
    unidad: number | string;
    piso: number | string;
    bloque: number | string;

    // datos
    fecha: string;            // ISO
    monto: string | number;
    metodo: MetodoPago;
    referencia?: string;
    adjunto_voucher?: string | null;

    // estado / auditoría
    estado: EstadoPago;
    motivo_anulacion?: string;
    usuario_anula?: number | string | null;
    fecha_anulacion?: string | null;

    // email recibo
    email_recibo?: string;

    // extras del serializer
    comprobante_pdf_url?: string | null;
    comprobante_serie?: string | null;
    comprobante_numero?: number | null;
};

type DRFPage<T> = {
    count: number;
    next: string | null;
    previous: string | null;
    results: T[];
};

export type ListPagosParams = {
    q?: string;
    ordering?: string;
    page?: number;
    pageSize?: number;

    estado?: EstadoPago;
    metodo?: MetodoPago;
    unidad?: number | string;
    piso?: number | string;
    bloque?: number | string;
    mis?: boolean;

    fecha_from?: string;
    fecha_to?: string;
    monto_min?: string | number;
    monto_max?: string | number;
};

/* =========================
   Helpers
   ========================= */

const BASE = "/finanzas"; // 👈 prefijo del router en backend

const normalizePago = (p: Pago): Pago => ({ ...p });

/* =========================
   Listado y detalle
   ========================= */

export async function listPagos(params: ListPagosParams = {}) {
    const qs = new URLSearchParams();

    if (params.q) qs.set("search", params.q);
    if (params.ordering) qs.set("ordering", params.ordering);

    if (params.page) qs.set("page", String(params.page));
    if (params.pageSize) qs.set("page_size", String(params.pageSize));

    if (params.estado) qs.set("estado", params.estado);
    if (params.metodo) qs.set("metodo", params.metodo);
    if (params.unidad != null) qs.set("unidad", String(params.unidad));
    if (params.piso != null) qs.set("piso", String(params.piso));
    if (params.bloque != null) qs.set("bloque", String(params.bloque));
    if (params.mis) qs.set("mis", "true");

    if (params.fecha_from) qs.set("fecha_from", params.fecha_from);
    if (params.fecha_to) qs.set("fecha_to", params.fecha_to);
    if (params.monto_min != null) qs.set("monto_min", String(params.monto_min));
    if (params.monto_max != null) qs.set("monto_max", String(params.monto_max));

    qs.set("_", String(Date.now()));

    const url = `${BASE}/pagos/?${qs.toString()}`;
    const data = await api.get<DRFPage<Pago> | Pago[]>(url);

    if (Array.isArray(data)) {
        return { items: data.map(normalizePago), total: data.length };
    }
    return { items: (data.results ?? []).map(normalizePago), total: data.count ?? 0 };
}

export async function getPago(id: Pago["id"]) {
    const p = await api.get<Pago>(`${BASE}/pagos/${id}/`);
    return normalizePago(p);
}

/* =========================
   Acciones sobre pagos
   ========================= */

export async function conciliarPago(id: Pago["id"]) {
    const p = await api.post<Pago>(`${BASE}/pagos/${id}/conciliar/`, {});
    return normalizePago(p);
}

export async function anularPago(id: Pago["id"], motivo?: string) {
    const body = motivo ? { motivo } : {};
    const p = await api.post<Pago>(`${BASE}/pagos/${id}/anular/`, body);
    return normalizePago(p);
}

/* =========================
   Acciones relacionadas con cuotas (pago y recibo)
   ========================= */

export type PagarCuotaBody = {
    monto: string | number;
    metodo?: MetodoPago;
    referencia?: string;
    email_recibo?: string;
};

/**
 * Registrar un pago de una cuota.
 * Backend: POST /finanzas/cuotas/:id/pagar/
 * Devuelve un Pago (con extras de comprobante si aplica).
 */
export async function pagarCuota(cuotaId: number | string, body: PagarCuotaBody) {
    const payload: Record<string, any> = { monto: body.monto };
    if (body.metodo) payload.metodo = body.metodo;
    if (body.referencia != null) payload.referencia = String(body.referencia);
    if (body.email_recibo != null) payload.email_recibo = String(body.email_recibo);

    const pago = await api.post<Pago>(`${BASE}/cuotas/${cuotaId}/pagar/`, payload);
    return normalizePago(pago);
}

/**
 * Obtener datos del comprobante de una cuota pagada.
 * Backend: GET /finanzas/cuotas/:id/recibo/
 */
export type Comprobante = {
    id: number | string;
    cuota: number | string;
    serie: number | string;
    numero: number;
    emitido_por: number | string;
    emitido_en: string;
    archivo_pdf?: string | null;
};

export async function getReciboCuota(cuotaId: number | string) {
    return api.get<Comprobante>(`${BASE}/cuotas/${cuotaId}/recibo/`);
}
