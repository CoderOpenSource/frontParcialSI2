// src/services/reportsFinanzas.ts
import { api } from "./api";

/* =========================================================
   Tipos comunes de filtros para reportes financieros
   ========================================================= */

export type FinanzasFilters = {
    /** YYYY-MM-DD */
    from?: string;
    /** YYYY-MM-DD */
    to?: string;
    bloque?: number | string;
    piso?: number | string;
    unidad?: number | string;

    /** cuotas: PEND | PAG | CANC ; pagos: REG | CONC | RECH | ANUL */
    estado?: string;

    /** pagos: EFECTIVO | QR | TARJETA | TRANSFER */
    metodo?: string;

    /** limitar a “mis” unidades si no es staff */
    mis?: "true" | "false";

    /** búsqueda libre (si el endpoint la soporta) */
    search?: string;

    /** ordering backend-style (e.g. "-fecha", "monto", etc.) */
    ordering?: string;

    /** paginación */
    page?: number;
    pageSize?: number;

    /** otros (por si el backend soporta límites en top deudores) */
    limit?: number;
};

/* =========================================================
   Endpoints base (sin /api, igual que otros servicios)
   ========================================================= */

const BASE_OVERVIEW       = "/reports/overview/";
const BASE_RECAUD         = "/reports/recaudacion/";
const BASE_CARTERA        = "/reports/cartera/";
const BASE_MORA_MULTAS    = "/reports/mora-multas/";
const BASE_TOP_DEUDORES   = "/reports/top-deudores/";
const BASE_CUOTAS         = "/reports/cuotas/";
const BASE_PAGOS          = "/reports/pagos/";

/* Exports - detalle (ya existentes) */
const BASE_CUOTAS_PDF     = "/reports/cuotas-pdf/";
const BASE_CUOTAS_XLSX    = "/reports/cuotas-xlsx/";
const BASE_CUOTAS_DOCX    = "/reports/cuotas-docx/";

const BASE_PAGOS_PDF      = "/reports/pagos-pdf/";
const BASE_PAGOS_XLSX     = "/reports/pagos-xlsx/";
const BASE_PAGOS_DOCX     = "/reports/pagos-docx/";

/* Exports - nuevos agregados */
const BASE_TOP_PDF        = "/reports/top-deudores-pdf/";
const BASE_TOP_XLSX       = "/reports/top-deudores-xlsx/";
const BASE_TOP_DOCX       = "/reports/top-deudores-docx/";

const BASE_RECAUD_PDF     = "/reports/recaudacion-pdf/";
const BASE_RECAUD_XLSX    = "/reports/recaudacion-xlsx/";
const BASE_RECAUD_DOCX    = "/reports/recaudacion-docx/";

const BASE_CARTERA_PDF    = "/reports/cartera-pdf/";
const BASE_CARTERA_XLSX   = "/reports/cartera-xlsx/";
const BASE_CARTERA_DOCX   = "/reports/cartera-docx/";

const BASE_MORAM_PDF      = "/reports/mora-multas-pdf/";
const BASE_MORAM_XLSX     = "/reports/mora-multas-xlsx/";
const BASE_MORAM_DOCX     = "/reports/mora-multas-docx/";

/* =========================================================
   Helpers
   ========================================================= */

function qs(params: Record<string, any>) {
    const u = new URLSearchParams();
    Object.entries(params).forEach(([k, v]) => {
        if (v === undefined || v === null || v === "") return;
        u.set(k, String(v));
    });
    // anti-cache
    u.set("_", String(Date.now()));
    return u.toString();
}

function triggerDownload(blob: Blob, filename: string) {
    const url = URL.createObjectURL(blob);
    const a = document.createElement("a");
    a.href = url;
    a.download = filename;
    document.body.appendChild(a);
    a.click();
    a.remove();
    setTimeout(() => URL.revokeObjectURL(url), 4000);
}

type FileKind = "pdf" | "xlsx" | "docx";

async function fetchBlob(pathWithQs: string, type: FileKind): Promise<Blob> {
    const res = await api.get<Blob | ArrayBuffer>(pathWithQs, {
        responseType: "blob",
        headers: { Accept: "*/*" },
    });

    if (res instanceof Blob) return res;

    if (res instanceof ArrayBuffer) {
        const mime =
            type === "pdf"
                ? "application/pdf"
                : type === "xlsx"
                    ? "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet"
                    : "application/vnd.openxmlformats-officedocument.wordprocessingml.document";
        return new Blob([res], { type: mime });
    }

    throw new Error("Respuesta inesperada al descargar archivo");
}

/* =========================================================
   API JSON — obtiene datos para pintar en el front
   ========================================================= */

export async function getOverview(filters: FinanzasFilters = {}): Promise<any> {
    const url = `${BASE_OVERVIEW}?${qs(filters)}`;
    return api.get<any>(url);
}

export async function getRecaudacion(filters: FinanzasFilters = {}): Promise<any> {
    const url = `${BASE_RECAUD}?${qs(filters)}`;
    return api.get<any>(url);
}

export async function getCartera(filters: FinanzasFilters = {}): Promise<any> {
    const url = `${BASE_CARTERA}?${qs(filters)}`;
    return api.get<any>(url);
}

export async function getMoraYMultas(filters: FinanzasFilters = {}): Promise<any> {
    const url = `${BASE_MORA_MULTAS}?${qs(filters)}`;
    return api.get<any>(url);
}

export async function getTopDeudores(filters: FinanzasFilters = {}): Promise<any> {
    const url = `${BASE_TOP_DEUDORES}?${qs(filters)}`;
    return api.get<any>(url);
}

/** detalle de CUOTAS en filas (rows) ya filtradas */
export async function getCuotas(filters: FinanzasFilters = {}): Promise<{ results: any[] }> {
    const url = `${BASE_CUOTAS}?${qs(filters)}`;
    return api.get<{ results: any[] }>(url);
}

/** detalle de PAGOS en filas (rows) ya filtradas */
export async function getPagos(filters: FinanzasFilters = {}): Promise<{ results: any[] }> {
    const url = `${BASE_PAGOS}?${qs(filters)}`;
    return api.get<{ results: any[] }>(url);
}

/* =========================================================
   EXPORTS (descargas) — usa los mismos filtros
   ========================================================= */
/** Helper interno */
function withInline(filters: FinanzasFilters, inline?: boolean) {
    return { ...filters, dl: inline ? undefined : "1" };
}

/** CUOTAS — PDF/XLSX/DOCX */
export async function downloadCuotasPdf(filters: FinanzasFilters = {}, opts?: { filename?: string; inline?: boolean }) {
    const url = `${BASE_CUOTAS_PDF}?${qs(withInline(filters, opts?.inline))}`;
    const blob = await fetchBlob(url, "pdf");
    triggerDownload(blob, opts?.filename ?? "cuotas.pdf");
}
export async function downloadCuotasXlsx(filters: FinanzasFilters = {}, opts?: { filename?: string }) {
    const url = `${BASE_CUOTAS_XLSX}?${qs(filters)}`;
    const blob = await fetchBlob(url, "xlsx");
    triggerDownload(blob, opts?.filename ?? "cuotas.xlsx");
}
export async function downloadCuotasDocx(filters: FinanzasFilters = {}, opts?: { filename?: string; inline?: boolean }) {
    const url = `${BASE_CUOTAS_DOCX}?${qs(withInline(filters, opts?.inline))}`;
    const blob = await fetchBlob(url, "docx");
    triggerDownload(blob, opts?.filename ?? "cuotas.docx");
}

/** PAGOS — PDF/XLSX/DOCX */
export async function downloadPagosPdf(filters: FinanzasFilters = {}, opts?: { filename?: string; inline?: boolean }) {
    const url = `${BASE_PAGOS_PDF}?${qs(withInline(filters, opts?.inline))}`;
    const blob = await fetchBlob(url, "pdf");
    triggerDownload(blob, opts?.filename ?? "pagos.pdf");
}
export async function downloadPagosXlsx(filters: FinanzasFilters = {}, opts?: { filename?: string }) {
    const url = `${BASE_PAGOS_XLSX}?${qs(filters)}`;
    const blob = await fetchBlob(url, "xlsx");
    triggerDownload(blob, opts?.filename ?? "pagos.xlsx");
}
export async function downloadPagosDocx(filters: FinanzasFilters = {}, opts?: { filename?: string; inline?: boolean }) {
    const url = `${BASE_PAGOS_DOCX}?${qs(withInline(filters, opts?.inline))}`;
    const blob = await fetchBlob(url, "docx");
    triggerDownload(blob, opts?.filename ?? "pagos.docx");
}

/** TOP DEUDORES — PDF/XLSX/DOCX */
export async function downloadTopDeudoresPdf(filters: FinanzasFilters = {}, opts?: { filename?: string; inline?: boolean }) {
    const url = `${BASE_TOP_PDF}?${qs(withInline(filters, opts?.inline))}`;
    const blob = await fetchBlob(url, "pdf");
    triggerDownload(blob, opts?.filename ?? "top-deudores.pdf");
}
export async function downloadTopDeudoresXlsx(filters: FinanzasFilters = {}, opts?: { filename?: string }) {
    const url = `${BASE_TOP_XLSX}?${qs(filters)}`;
    const blob = await fetchBlob(url, "xlsx");
    triggerDownload(blob, opts?.filename ?? "top-deudores.xlsx");
}
export async function downloadTopDeudoresDocx(filters: FinanzasFilters = {}, opts?: { filename?: string; inline?: boolean }) {
    const url = `${BASE_TOP_DOCX}?${qs(withInline(filters, opts?.inline))}`;
    const blob = await fetchBlob(url, "docx");
    triggerDownload(blob, opts?.filename ?? "top-deudores.docx");
}

/** RECAUDACIÓN — PDF/XLSX/DOCX */
export async function downloadRecaudacionPdf(filters: FinanzasFilters = {}, opts?: { filename?: string; inline?: boolean }) {
    const url = `${BASE_RECAUD_PDF}?${qs(withInline(filters, opts?.inline))}`;
    const blob = await fetchBlob(url, "pdf");
    triggerDownload(blob, opts?.filename ?? "recaudacion.pdf");
}
export async function downloadRecaudacionXlsx(filters: FinanzasFilters = {}, opts?: { filename?: string }) {
    const url = `${BASE_RECAUD_XLSX}?${qs(filters)}`;
    const blob = await fetchBlob(url, "xlsx");
    triggerDownload(blob, opts?.filename ?? "recaudacion.xlsx");
}
export async function downloadRecaudacionDocx(filters: FinanzasFilters = {}, opts?: { filename?: string; inline?: boolean }) {
    const url = `${BASE_RECAUD_DOCX}?${qs(withInline(filters, opts?.inline))}`;
    const blob = await fetchBlob(url, "docx");
    triggerDownload(blob, opts?.filename ?? "recaudacion.docx");
}

/** CARTERA (aging) — PDF/XLSX/DOCX */
export async function downloadCarteraPdf(filters: FinanzasFilters = {}, opts?: { filename?: string; inline?: boolean }) {
    const url = `${BASE_CARTERA_PDF}?${qs(withInline(filters, opts?.inline))}`;
    const blob = await fetchBlob(url, "pdf");
    triggerDownload(blob, opts?.filename ?? "cartera-aging.pdf");
}
export async function downloadCarteraXlsx(filters: FinanzasFilters = {}, opts?: { filename?: string }) {
    const url = `${BASE_CARTERA_XLSX}?${qs(filters)}`;
    const blob = await fetchBlob(url, "xlsx");
    triggerDownload(blob, opts?.filename ?? "cartera-aging.xlsx");
}
export async function downloadCarteraDocx(filters: FinanzasFilters = {}, opts?: { filename?: string; inline?: boolean }) {
    const url = `${BASE_CARTERA_DOCX}?${qs(withInline(filters, opts?.inline))}`;
    const blob = await fetchBlob(url, "docx");
    triggerDownload(blob, opts?.filename ?? "cartera-aging.docx");
}

/** MORA & MULTAS — PDF/XLSX/DOCX */
export async function downloadMoraMultasPdf(filters: FinanzasFilters = {}, opts?: { filename?: string; inline?: boolean }) {
    const url = `${BASE_MORAM_PDF}?${qs(withInline(filters, opts?.inline))}`;
    const blob = await fetchBlob(url, "pdf");
    triggerDownload(blob, opts?.filename ?? "mora-multas.pdf");
}
export async function downloadMoraMultasXlsx(filters: FinanzasFilters = {}, opts?: { filename?: string }) {
    const url = `${BASE_MORAM_XLSX}?${qs(filters)}`;
    const blob = await fetchBlob(url, "xlsx");
    triggerDownload(blob, opts?.filename ?? "mora-multas.xlsx");
}
export async function downloadMoraMultasDocx(filters: FinanzasFilters = {}, opts?: { filename?: string; inline?: boolean }) {
    const url = `${BASE_MORAM_DOCX}?${qs(withInline(filters, opts?.inline))}`;
    const blob = await fetchBlob(url, "docx");
    triggerDownload(blob, opts?.filename ?? "mora-multas.docx");
}
