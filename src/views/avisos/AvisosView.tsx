import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { toast } from "sonner";
import {
    listAvisos,
    createAviso,
    updateAviso,
    deleteAviso,
    publicarAviso,
    archivarAviso,
    type Aviso,
    type AvisoPrioridad,
    type AvisoEstadoBackend,
    type AvisoEstadoFront, // 👈 del service nuevo
} from "../../services/avisos";
import {
    listBloquesLite,
    listPisosByBloqueLite,
    listUnidadesLite,
} from "../../services/estructura";
import { ROLES_UI, type Role } from "../../services/users";

/* =============== Helpers comunes =============== */
function useDebouncedValue<T>(value: T, delay = 350) {
    const [debounced, setDebounced] = useState(value);
    useEffect(() => {
        const id = setTimeout(() => setDebounced(value), delay);
        return () => clearTimeout(id);
    }, [value, delay]);
    return debounced;
}

const Spinner = () => (
    <svg className="h-4 w-4 animate-spin" viewBox="0 0 24 24">
        <circle className="opacity-25" cx="12" cy="12" r="10" stroke="currentColor" strokeWidth="4" />
        <path className="opacity-75" fill="currentColor" d="M4 12a8 8 0 0 1 8-8v4a4 4 0 0 0-4 4H4z" />
    </svg>
);

const Badge = ({
                   children,
                   variant = "muted",
               }: {
    children: React.ReactNode;
    variant?: "muted" | "info" | "success" | "warning" | "danger";
}) => {
    const cls =
        variant === "success"
            ? "bg-green-100 text-green-700"
            : variant === "warning"
                ? "bg-amber-100 text-amber-700"
                : variant === "danger"
                    ? "bg-red-100 text-red-700"
                    : variant === "info"
                        ? "bg-blue-100 text-blue-700"
                        : "bg-gray-100 text-gray-700";
    return <span className={`inline-flex items-center rounded-full px-2 py-0.5 text-xs ${cls}`}>{children}</span>;
};

/* =============== Estados/Prioridades UI =============== */
type AvisoEstado = AvisoEstadoFront; // BORR|PUB|ARCH en la UI

const PRIORIDAD_LABEL: Record<AvisoPrioridad, string> = {
    LOW: "Baja",
    MED: "Media",
    HIGH: "Alta",
};
const ESTADO_LABEL: Record<AvisoEstado | "SCHED", string> = {
    BORR: "Borrador",
    PUB: "Publicado",
    ARCH: "Archivado",
    SCHED: "Programado",
};
const priVariant = (p?: AvisoPrioridad) => (p === "HIGH" ? "danger" : p === "MED" ? "warning" : "muted");
const estVariant = (e?: AvisoEstado | "SCHED") => (e === "PUB" ? "success" : e === "ARCH" ? "muted" : "info");

/* =============== Mapeos estado front/back =============== */
const mapEstadoBackToFront = (e?: AvisoEstadoBackend): AvisoEstado | "SCHED" => {
    if (!e) return "BORR";
    if (e === "DRAFT") return "BORR";
    if (e === "SCHED") return "SCHED";
    return e as AvisoEstado; // PUB | ARCH
};

/* =============== Tipos de Form =============== */
type FormAviso = {
    id?: Aviso["id"];
    titulo: string;
    contenido?: string;
    prioridad: AvisoPrioridad;
    estado: AvisoEstado;               // UI (BORR|PUB|ARCH)
    vigencia_inicio?: string | null;   // YYYY-MM-DD
    vigencia_fin?: string | null;      // YYYY-MM-DD
    to_all: boolean;
    bloque_ids: Array<number | string>;
    piso_ids: Array<number | string>;
    unidad_ids: Array<number | string>;
    roles: Role[];
    adjunto?: File | null;
};

const emptyForm: FormAviso = {
    titulo: "",
    contenido: "",
    prioridad: "MED",
    estado: "BORR",
    vigencia_inicio: "",
    vigencia_fin: "",
    to_all: true,
    bloque_ids: [],
    piso_ids: [],
    unidad_ids: [],
    roles: [],
    adjunto: null,
};

/* Util: sacar nombre amigable de una URL */
function filenameFromUrl(url: string): string {
    try {
        const u = new URL(url);
        return decodeURIComponent(u.pathname.split("/").pop() || "archivo");
    } catch {
        return "archivo";
    }
}

/* =============== Vista =============== */
export default function AvisosView() {
    // filtros / paginación
    const [q, setQ] = useState("");
    const [estadoFilter, setEstadoFilter] = useState<AvisoEstado | "">("");
    const [prioridadFilter, setPrioridadFilter] = useState<AvisoPrioridad | "">("");
    const [vigenteOnly, setVigenteOnly] = useState<boolean>(false);

    // evita publicado_at si no lo anotas en backend
    const [ordering, setOrdering] = useState<string>("-prioridad,-created_at");
    const [page, setPage] = useState(1);
    const [pageSize] = useState(10);
    const [total, setTotal] = useState(0);

    const qDebounced = useDebouncedValue(q, 300);

    // datos
    const [items, setItems] = useState<Aviso[]>([]);
    const [loading, setLoading] = useState(true);
    const [error, setError] = useState<string | null>(null);

    // crear/editar
    const [showForm, setShowForm] = useState(false);
    const [saving, setSaving] = useState(false);
    const [editing, setEditing] = useState<FormAviso | null>(null);
    const [removeAdj, setRemoveAdj] = useState(false);

    // ▶️ NUEVO: estado para adjunto existente/preview nombre
    const [adjuntoUrl, setAdjuntoUrl] = useState<string | null>(null);
    const [adjuntoName, setAdjuntoName] = useState<string | null>(null);

    // eliminar
    const [confirmId, setConfirmId] = useState<Aviso["id"] | null>(null);
    const [deleting, setDeleting] = useState(false);

    // combos segmentación
    const [bloquesOpts, setBloquesOpts] = useState<Array<{ id: number | string; label: string }>>([]);
    const [pisosOpts, setPisosOpts] = useState<Array<{ id: number | string; label: string }>>([]);
    const [unidadesOpts, setUnidadesOpts] = useState<Array<{ id: number | string; label: string }>>([]);
    const [bloqueForPisos, setBloqueForPisos] = useState<number | string | "">("");

    const reqSeqRef = useRef(0);
    const totalPages = useMemo(() => Math.max(1, Math.ceil(total / pageSize)), [total, pageSize]);

    /* ---------- fetch lista ---------- */
    const fetchList = useCallback(async () => {
        const mySeq = ++reqSeqRef.current;
        try {
            setLoading(true);
            const { items, total } = await listAvisos({
                q: qDebounced,
                page,
                pageSize,
                ordering,
                ...(estadoFilter ? { estado: (estadoFilter === "BORR" ? "DRAFT" : estadoFilter) as AvisoEstadoBackend } : {}),
                ...(prioridadFilter ? { prioridad: prioridadFilter } : {}),
                ...(vigenteOnly ? { /* backend lo ignorará si no hay filtro */ } : {}),
            });
            if (mySeq !== reqSeqRef.current) return;
            setItems(items ?? []);
            setTotal(Number(total ?? 0));
            setError(null);
        } catch (e: any) {
            if (mySeq !== reqSeqRef.current) return;
            const msg = e?.message || "Error cargando avisos";
            setError(msg);
            toast.error(msg);
        } finally {
            if (mySeq === reqSeqRef.current) setLoading(false);
        }
    }, [qDebounced, page, pageSize, ordering, estadoFilter, prioridadFilter, vigenteOnly]);

    useEffect(() => { fetchList(); }, [fetchList]);

    /* ---------- combos segmentación ---------- */
    useEffect(() => {
        (async () => {
            try {
                const b = await listBloquesLite();
                setBloquesOpts(b);
                const u = await listUnidadesLite(); // multiselección rápida
                setUnidadesOpts(u);
            } catch (e: any) {
                toast.error(e?.message || "No se pudieron cargar opciones");
            }
        })();
    }, []);

    useEffect(() => {
        (async () => {
            if (bloqueForPisos) {
                try {
                    const p = await listPisosByBloqueLite(bloqueForPisos);
                    setPisosOpts(p);
                } catch (e: any) {
                    toast.error(e?.message || "No se pudieron cargar pisos");
                }
            } else {
                setPisosOpts([]);
            }
        })();
    }, [bloqueForPisos]);

    /* ---------- form helpers ---------- */
    const resetFormState = () => {
        setShowForm(false);
        setEditing(null);
        setRemoveAdj(false);
        setAdjuntoUrl(null);
        setAdjuntoName(null);
    };

    const openCreate = () => {
        resetFormState();
        setEditing({ ...emptyForm });
        setShowForm(true);
    };

    const openEdit = (a: Aviso) => {
        resetFormState();

        // map backend → UI form
        const estFront = mapEstadoBackToFront(a.estado);
        const to_all = !(a.bloques?.length || a.pisos?.length || a.unidades?.length || a.roles?.length);
        const toDate = (iso?: string | null) => (iso ? iso.slice(0, 10) : ""); // YYYY-MM-DD

        setEditing({
            id: a.id,
            titulo: a.titulo ?? "",
            contenido: (a as any).mensaje ?? "", // backend usa 'mensaje'
            prioridad: a.prioridad ?? "MED",
            estado: estFront === "SCHED" ? "BORR" : estFront, // en UI no exponemos SCHED explícito
            vigencia_inicio: toDate((a as any).vigente_desde),
            vigencia_fin: toDate((a as any).vigente_hasta),
            to_all,
            bloque_ids: (a as any).bloques ?? [],
            piso_ids: (a as any).pisos ?? [],
            unidad_ids: (a as any).unidades ?? [],
            roles: ((a as any).roles ?? []) as Role[],
            adjunto: null,
        });

        // ▶️ cargar URL/nombre del adjunto existente
        const url = (a as any).adjunto_url ?? (a as any).adjunto ?? null;
        setAdjuntoUrl(url);
        setAdjuntoName(url ? filenameFromUrl(url) : null);

        setShowForm(true);
    };

    const onChangeAdjunto = (file: File | null) => {
        setEditing((s) => ({ ...(s as FormAviso), adjunto: file }));
        setRemoveAdj(false);
        if (file) {
            // si se selecciona uno nuevo, ocultamos el link previo
            setAdjuntoUrl(null);
            setAdjuntoName(file.name);
        } else {
            setAdjuntoName(null);
        }
    };

    const onSubmit = async (e: React.FormEvent) => {
        e.preventDefault();
        if (!editing) return;

        if (!editing.titulo.trim()) {
            toast.error("El título es obligatorio.");
            return;
        }
        if (
            !editing.to_all &&
            editing.bloque_ids.length === 0 &&
            editing.piso_ids.length === 0 &&
            editing.unidad_ids.length === 0 &&
            (editing.roles?.length ?? 0) === 0
        ) {
            toast.error("Define al menos un criterio de segmentación o marca 'Para todos'.");
            return;
        }

        setSaving(true);
        try {
            const body: any = {
                titulo: editing.titulo.trim(),
                contenido: editing.contenido ?? "",
                prioridad: editing.prioridad,
                estado: editing.estado, // el service lo mapea a DRAFT si viene BORR
                vigencia_inicio: editing.vigencia_inicio || null,
                vigencia_fin: editing.vigencia_fin || null,
                to_all: editing.to_all,
                bloque_ids: editing.to_all ? [] : editing.bloque_ids,
                piso_ids: editing.to_all ? [] : editing.piso_ids,
                unidad_ids: editing.to_all ? [] : editing.unidad_ids,
                roles: editing.to_all ? [] : editing.roles,
            };

            if (editing.adjunto) body.adjunto = editing.adjunto;
            else if (removeAdj) body.adjunto = null;

            if (editing.id) {
                const p = updateAviso(editing.id, body, { partial: true });
                toast.promise(p, {
                    loading: "Actualizando aviso…",
                    success: "Aviso actualizado",
                    error: (err) => err?.message || "Error al actualizar",
                });
                await p;
            } else {
                const p = createAviso(body);
                toast.promise(p, {
                    loading: "Creando aviso…",
                    success: "Aviso creado",
                    error: (err) => err?.message || "Error al crear",
                });
                await p;
                setPage(1);
            }
            resetFormState();
            await fetchList();
        } finally {
            setSaving(false);
        }
    };

    /* ---------- acciones rápidas ---------- */
    const onPublicar = async (id: Aviso["id"]) => {
        const p = publicarAviso(id);
        toast.promise(p, { loading: "Publicando…", success: "Aviso publicado", error: (e) => e?.message || "Error al publicar" });
        await p;
        await fetchList();
    };
    const onArchivar = async (id: Aviso["id"]) => {
        const p = archivarAviso(id);
        toast.promise(p, { loading: "Archivando…", success: "Aviso archivado", error: (e) => e?.message || "Error al archivar" });
        await p;
        await fetchList();
    };

    /* ---------- delete ---------- */
    const avisoToDelete = confirmId != null ? items.find((i) => i.id === confirmId) : null;

    const onDelete = async () => {
        if (!confirmId) return;
        const id = confirmId;
        setDeleting(true);
        try {
            const p = deleteAviso(id);
            toast.promise(p, {
                loading: "Eliminando…",
                success: "Aviso eliminado",
                error: (err) => err?.message || "Error al eliminar",
            });
            await p;
            setConfirmId(null);
            const nextCount = total - 1;
            const nextPage = Math.min(page, Math.max(1, Math.ceil(nextCount / pageSize)));
            setPage(nextPage);
            await fetchList();
        } finally {
            setDeleting(false);
        }
    };

    /* =============== Render =============== */
    return (
        <div className="mt-6">
            {/* Toolbar & filtros */}
            <div className="flex flex-col gap-3 sm:flex-row sm:items-end sm:justify-between">
                <div className="grid w-full grid-cols-1 gap-2 sm:w-auto sm:grid-cols-2 md:grid-cols-5">
                    {/* search */}
                    <div className="relative">
            <span className="pointer-events-none absolute left-3 top-1/2 -translate-y-1/2 text-gray-400">
              <svg className="h-4 w-4" viewBox="0 0 24 24" fill="none" stroke="currentColor">
                <circle cx="11" cy="11" r="7" strokeWidth="1.5" />
                <path d="M21 21l-3.6-3.6" strokeWidth="1.5" />
              </svg>
            </span>
                        <input
                            value={q}
                            onChange={(e) => { setQ(e.target.value); setPage(1); }}
                            placeholder="Buscar por título o mensaje…"
                            className="w-full rounded-2xl border px-10 py-2 text-sm outline-none focus:ring-2 focus:ring-black/10"
                        />
                    </div>

                    {/* estado */}
                    <select
                        value={estadoFilter}
                        onChange={(e) => { setEstadoFilter(e.target.value as AvisoEstado | ""); setPage(1); }}
                        className="w-full rounded-2xl border px-3 py-2 text-sm outline-none focus:ring-2 focus:ring-black/10"
                        title="Estado"
                    >
                        <option value="">Todos los estados</option>
                        <option value="BORR">Borrador</option>
                        <option value="PUB">Publicado</option>
                        <option value="ARCH">Archivado</option>
                    </select>

                    {/* prioridad */}
                    <select
                        value={prioridadFilter}
                        onChange={(e) => { setPrioridadFilter(e.target.value as AvisoPrioridad | ""); setPage(1); }}
                        className="w-full rounded-2xl border px-3 py-2 text-sm outline-none focus:ring-2 focus:ring-black/10"
                        title="Prioridad"
                    >
                        <option value="">Todas las prioridades</option>
                        <option value="HIGH">Alta</option>
                        <option value="MED">Media</option>
                        <option value="LOW">Baja</option>
                    </select>

                    {/* vigente (solo UI) */}
                    <label className="inline-flex items-center gap-2 rounded-2xl border px-3 py-2 text-sm">
                        <input type="checkbox" checked={vigenteOnly} onChange={(e) => { setVigenteOnly(e.target.checked); setPage(1); }} />
                        Solo vigentes
                    </label>

                    {/* ordering */}
                    <select
                        value={ordering}
                        onChange={(e) => { setOrdering(e.target.value); setPage(1); }}
                        className="w-full rounded-2xl border px-3 py-2 text-sm outline-none focus:ring-2 focus:ring-black/10"
                        title="Ordenar por"
                    >
                        <option value="-prioridad,-created_at">Orden: Prioridad/Creado (desc)</option>
                        <option value="-created_at">Orden: Creado (reciente)</option>
                        <option value="titulo">Orden: Título (asc)</option>
                        <option value="-titulo">Orden: Título (desc)</option>
                    </select>
                </div>

                <div className="flex items-center gap-2">
                    <Badge>{total} avisos</Badge>
                    <button
                        onClick={openCreate}
                        className="inline-flex items-center gap-2 rounded-2xl border px-3 py-2 text-sm font-medium transition hover:bg-black hover:text-white"
                    >
                        <svg className="h-4 w-4" viewBox="0 0 24 24" fill="none" stroke="currentColor">
                            <path d="M12 5v14M5 12h14" strokeWidth="1.5" />
                        </svg>
                        Nuevo aviso
                    </button>
                </div>
            </div>

            {/* Tabla / Cards */}
            <div className="mt-4">
                {loading ? (
                    <div className="flex items-center gap-2 text-sm text-gray-500">
                        <Spinner /> Cargando avisos…
                    </div>
                ) : error ? (
                    <div className="text-sm text-red-600">Error: {error}</div>
                ) : items.length === 0 ? (
                    <div className="rounded-2xl border p-6 text-sm text-gray-600">No hay avisos.</div>
                ) : (
                    <>
                        {/* Desktop table */}
                        <div className="hidden rounded-2xl border md:block">
                            <div className="max-h=[60vh] overflow-y-auto overscroll-contain" style={{ scrollbarGutter: "stable" }}>
                                <table className="w-full text-sm">
                                    <thead className="sticky top-0 z-10 bg-gray-50 text-left text-gray-600 shadow-sm">
                                    <tr>
                                        <th className="px-4 py-2">Título</th>
                                        <th className="px-4 py-2">Prioridad</th>
                                        <th className="px-4 py-2">Estado</th>
                                        <th className="px-4 py-2">Vigencia</th>
                                        <th className="px-4 py-2">Segmentación</th>
                                        <th className="w-72 px-4 py-2 text-right">Acciones</th>
                                    </tr>
                                    </thead>
                                    <tbody>
                                    {items.map((a) => {
                                        const estUI = mapEstadoBackToFront(a.estado);
                                        const urlAdj = (a as any).adjunto_url ?? (a as any).adjunto ?? null;
                                        return (
                                            <tr key={a.id} className="border-t">
                                                <td className="px-4 py-2 font-medium text-gray-900 truncate max-w-[22rem]" title={a.titulo}>
                            <span className="inline-flex items-center gap-2">
                              {a.titulo}
                                {urlAdj && (
                                    <span className="inline-flex items-center gap-1 text-xs text-gray-600">
        <span className="text-gray-500">Archivo:</span>
        <a
            href={urlAdj}
            target="_blank"
            rel="noopener noreferrer"
            className="text-blue-600 hover:underline"
            title="Ver adjunto"
            onClick={(e) => e.stopPropagation()}
        >
          📎
        </a>
      </span>
                                )}
                            </span>
                                                </td>
                                                <td className="px-4 py-2"><Badge variant={priVariant(a.prioridad)}>{PRIORIDAD_LABEL[a.prioridad]}</Badge></td>
                                                <td className="px-4 py-2"><Badge variant={estVariant(estUI)}>{ESTADO_LABEL[estUI]}</Badge></td>
                                                <td className="px-4 py-2">
                                                    {(a as any).vigente_desde?.slice(0,10) || "—"} {(a as any).vigente_hasta ? `→ ${(a as any).vigente_hasta.slice(0,10)}` : ""}
                                                </td>
                                                <td className="px-4 py-2 text-xs text-gray-700">
                                                    {!( (a as any).bloques?.length || (a as any).pisos?.length || (a as any).unidades?.length || (a as any).roles?.length) ? (
                                                        <Badge variant="info">Para todos</Badge>
                                                    ) : (
                                                        <div className="flex flex-wrap gap-1">
                                                            {!!((a as any).bloques?.length) && <Badge variant="muted">{(a as any).bloques.length} bloques</Badge>}
                                                            {!!((a as any).pisos?.length) && <Badge variant="muted">{(a as any).pisos.length} pisos</Badge>}
                                                            {!!((a as any).unidades?.length) && <Badge variant="muted">{(a as any).unidades.length} unidades</Badge>}
                                                            {!!((a as any).roles?.length) && <Badge variant="muted">{(a as any).roles.length} roles</Badge>}
                                                        </div>
                                                    )}
                                                </td>
                                                <td className="px-4 py-2">
                                                    <div className="flex flex-wrap items-center justify-end gap-3">
                                                        {estUI !== "PUB" && (
                                                            <button className="text-emerald-700 hover:underline" onClick={() => onPublicar(a.id)}>Publicar</button>
                                                        )}
                                                        {estUI === "PUB" && (
                                                            <button className="text-amber-700 hover:underline" onClick={() => onArchivar(a.id)}>Archivar</button>
                                                        )}
                                                        <button className="text-gray-700 hover:underline" onClick={() => openEdit(a)}>Editar</button>
                                                        <button className="text-red-600 hover:underline" onClick={() => setConfirmId(a.id)}>Eliminar</button>
                                                    </div>
                                                </td>
                                            </tr>
                                        );
                                    })}
                                    </tbody>
                                </table>
                            </div>
                        </div>

                        {/* Mobile cards */}
                        <div className="grid gap-2 md:hidden">
                            {items.map((a) => {
                                const estUI = mapEstadoBackToFront(a.estado);
                                const urlAdj = (a as any).adjunto_url ?? (a as any).adjunto ?? null;
                                return (
                                    <div key={a.id} className="rounded-2xl border p-3">
                                        <div className="flex items-start justify-between gap-3">
                                            <div className="min-w-0">
                                                <div className="truncate text-sm font-semibold text-gray-900">
                          <span className="inline-flex items-center gap-2">
                            {a.titulo}
                              {urlAdj && (
                                  <a
                                      href={urlAdj}
                                      target="_blank"
                                      rel="noopener noreferrer"
                                      className="text-blue-600"
                                      title="Ver adjunto"
                                      onClick={(e) => e.stopPropagation()}
                                  >
                                      📎
                                  </a>
                              )}
                          </span>
                                                </div>
                                                <div className="mt-1 flex flex-wrap items-center gap-2 text-xs">
                                                    <Badge variant={priVariant(a.prioridad)}>{PRIORIDAD_LABEL[a.prioridad]}</Badge>
                                                    <Badge variant={estVariant(estUI)}>{ESTADO_LABEL[estUI]}</Badge>
                                                    {!( (a as any).bloques?.length || (a as any).pisos?.length || (a as any).unidades?.length || (a as any).roles?.length) ? (
                                                        <Badge variant="info">Todos</Badge>
                                                    ) : (
                                                        <>
                                                            {!!((a as any).bloques?.length) && <Badge>{(a as any).bloques.length} bloques</Badge>}
                                                            {!!((a as any).pisos?.length) && <Badge>{(a as any).pisos.length} pisos</Badge>}
                                                            {!!((a as any).unidades?.length) && <Badge>{(a as any).unidades.length} unidades</Badge>}
                                                            {!!((a as any).roles?.length) && <Badge>{(a as any).roles.length} roles</Badge>}
                                                        </>
                                                    )}
                                                </div>
                                                <div className="mt-1 text-xs text-gray-600">
                                                    Vigencia: {(a as any).vigente_desde?.slice(0,10) || "—"} {(a as any).vigente_hasta ? `→ ${(a as any).vigente_hasta.slice(0,10)}` : ""}
                                                </div>
                                            </div>
                                            <div className="flex flex-col items-end gap-1 text-xs">
                                                {estUI !== "PUB" && (
                                                    <button className="text-emerald-700 hover:underline" onClick={() => onPublicar(a.id)}>Publicar</button>
                                                )}
                                                {estUI === "PUB" && (
                                                    <button className="text-amber-700 hover:underline" onClick={() => onArchivar(a.id)}>Archivar</button>
                                                )}
                                                <button className="text-gray-700 hover:underline" onClick={() => openEdit(a)}>Editar</button>
                                                <button className="text-red-600 hover:underline" onClick={() => setConfirmId(a.id)}>Eliminar</button>
                                            </div>
                                        </div>
                                    </div>
                                );
                            })}
                        </div>
                    </>
                )}
            </div>

            {/* Paginación simple */}
            <div className="mt-4 flex items-center justify-between">
                <div className="text-xs text-gray-600">Página {page} de {totalPages}</div>
                <div className="flex items-center gap-2">
                    <button className="rounded-xl border px-3 py-1 text-sm disabled:opacity-50" onClick={() => setPage((p) => Math.max(1, p - 1))} disabled={page <= 1}>
                        Anterior
                    </button>
                    <button className="rounded-xl border px-3 py-1 text-sm disabled:opacity-50" onClick={() => setPage((p) => Math.min(totalPages, p + 1))} disabled={page >= totalPages}>
                        Siguiente
                    </button>
                </div>
            </div>

            {/* Modal Crear/Editar */}
            {showForm && editing && (
                <div
                    className="fixed inset-0 z-50 grid place-items-center bg-black/40 p-4"
                    role="dialog"
                    aria-modal="true"
                    onKeyDown={(e) => e.key === "Escape" && resetFormState()}
                >
                    <div className="w-full max-w-3xl max-h-[85vh] overflow-y-auto overscroll-contain rounded-2xl bg-white p-5 shadow-lg">

                    <div className="flex items-center justify-between">
                            <h3 className="text-lg font-semibold">{editing.id ? "Editar aviso" : "Nuevo aviso"}</h3>
                            <button className="rounded-full p-1 text-gray-500 hover:bg-gray-100" onClick={resetFormState} aria-label="Cerrar">✕</button>
                        </div>

                        <form className="mt-3 space-y-3" onSubmit={onSubmit}>
                            <div className="grid grid-cols-1 gap-3 sm:grid-cols-3">
                                <div className="sm:col-span-2">
                                    <label className="text-sm text-gray-700">Título</label>
                                    <input
                                        className="mt-1 w-full rounded-xl border px-3 py-2 text-sm outline-none focus:ring-2 focus:ring-black/10"
                                        value={editing.titulo}
                                        onChange={(e) => setEditing((s) => ({ ...(s as FormAviso), titulo: e.target.value }))}
                                        required
                                    />
                                </div>
                                <div>
                                    <label className="text-sm text-gray-700">Prioridad</label>
                                    <select
                                        className="mt-1 w-full rounded-xl border px-3 py-2 text-sm outline-none focus:ring-2 focus:ring-black/10"
                                        value={editing.prioridad}
                                        onChange={(e) => setEditing((s) => ({ ...(s as FormAviso), prioridad: e.target.value as AvisoPrioridad }))}
                                    >
                                        <option value="HIGH">Alta</option>
                                        <option value="MED">Media</option>
                                        <option value="LOW">Baja</option>
                                    </select>
                                </div>
                            </div>

                            <div>
                                <label className="text-sm text-gray-700">Contenido</label>
                                <textarea
                                    rows={4}
                                    className="mt-1 w-full rounded-xl border px-3 py-2 text-sm outline-none focus:ring-2 focus:ring-black/10"
                                    placeholder="Texto del aviso (puede ser Markdown/HTML según backend)"
                                    value={editing.contenido ?? ""}
                                    onChange={(e) => setEditing((s) => ({ ...(s as FormAviso), contenido: e.target.value }))}
                                />
                            </div>

                            <div className="grid grid-cols-1 gap-3 sm:grid-cols-3">
                                <div>
                                    <label className="text-sm text-gray-700">Estado</label>
                                    <select
                                        className="mt-1 w-full rounded-xl border px-3 py-2 text-sm outline-none focus:ring-2 focus:ring-black/10"
                                        value={editing.estado}
                                        onChange={(e) => setEditing((s) => ({ ...(s as FormAviso), estado: e.target.value as AvisoEstado }))}
                                    >
                                        <option value="BORR">Borrador</option>
                                        <option value="PUB">Publicado</option>
                                        <option value="ARCH">Archivado</option>
                                    </select>
                                </div>
                                <div>
                                    <label className="text-sm text-gray-700">Vigencia inicio</label>
                                    <input
                                        type="date"
                                        className="mt-1 w-full rounded-xl border px-3 py-2 text-sm outline-none focus:ring-2 focus:ring-black/10"
                                        value={editing.vigencia_inicio ?? ""}
                                        onChange={(e) => setEditing((s) => ({ ...(s as FormAviso), vigencia_inicio: e.target.value || "" }))}
                                    />
                                </div>
                                <div>
                                    <label className="text-sm text-gray-700">Vigencia fin</label>
                                    <input
                                        type="date"
                                        className="mt-1 w-full rounded-xl border px-3 py-2 text-sm outline-none focus:ring-2 focus:ring-black/10"
                                        value={editing.vigencia_fin ?? ""}
                                        onChange={(e) => setEditing((s) => ({ ...(s as FormAviso), vigencia_fin: e.target.value || "" }))}
                                    />
                                </div>
                            </div>

                            {/* Segmentación */}
                            <div className="rounded-xl border p-3">
                                <div className="flex items-center justify-between">
                                    <label className="text-sm font-medium text-gray-700">Segmentación</label>
                                    <label className="inline-flex items-center gap-2 text-sm text-gray-700">
                                        <input
                                            type="checkbox"
                                            checked={editing.to_all}
                                            onChange={(e) => setEditing((s) => ({ ...(s as FormAviso), to_all: e.target.checked }))}
                                        />
                                        Para todos
                                    </label>
                                </div>

                                {!editing.to_all && (
                                    <div className="mt-3 grid grid-cols-1 gap-3 md:grid-cols-3">
                                        {/* Bloques (multi) */}
                                        <div>
                                            <label className="text-sm text-gray-700">Bloques</label>
                                            <select
                                                multiple
                                                className="mt-1 w-full rounded-xl border px-3 py-2 text-sm outline-none focus:ring-2 focus:ring-black/10 h-28"
                                                value={editing.bloque_ids.map(String)}
                                                onChange={(e) => {
                                                    const vals = Array.from(e.target.selectedOptions).map((o) => Number(o.value));
                                                    setEditing((s) => ({ ...(s as FormAviso), bloque_ids: vals }));
                                                }}
                                            >
                                                {bloquesOpts.map((b) => <option key={b.id} value={String(b.id)}>{b.label}</option>)}
                                            </select>
                                        </div>

                                        {/* Pisos por bloque (dep) */}
                                        <div>
                                            <label className="text-sm text-gray-700">Pisos (por bloque)</label>
                                            <div className="grid grid-cols-[1fr_auto] gap-2">
                                                <select
                                                    className="mt-1 w-full rounded-xl border px-3 py-2 text-sm outline-none focus:ring-2 focus:ring-black/10"
                                                    value={String(bloqueForPisos || "")}
                                                    onChange={(e) => setBloqueForPisos(e.target.value === "" ? "" : Number(e.target.value))}
                                                >
                                                    <option value="">— Selecciona un bloque —</option>
                                                    {bloquesOpts.map((b) => <option key={b.id} value={String(b.id)}>{b.label}</option>)}
                                                </select>
                                            </div>
                                            <select
                                                multiple
                                                className="mt-2 w-full rounded-xl border px-3 py-2 text-sm outline-none focus:ring-2 focus:ring-black/10 h-28"
                                                value={editing.piso_ids.map(String)}
                                                onChange={(e) => {
                                                    const vals = Array.from(e.target.selectedOptions).map((o) => Number(o.value));
                                                    setEditing((s) => ({ ...(s as FormAviso), piso_ids: vals }));
                                                }}
                                                disabled={!bloqueForPisos || pisosOpts.length === 0}
                                            >
                                                {pisosOpts.map((p) => <option key={p.id} value={String(p.id)}>{p.label}</option>)}
                                            </select>
                                        </div>

                                        {/* Unidades (multi) */}
                                        <div>
                                            <label className="text-sm text-gray-700">Unidades</label>
                                            <select
                                                multiple
                                                className="mt-1 w-full rounded-xl border px-3 py-2 text-sm outline-none focus:ring-2 focus:ring-black/10 h-28"
                                                value={editing.unidad_ids.map(String)}
                                                onChange={(e) => {
                                                    const vals = Array.from(e.target.selectedOptions).map((o) => Number(o.value));
                                                    setEditing((s) => ({ ...(s as FormAviso), unidad_ids: vals }));
                                                }}
                                            >
                                                {unidadesOpts.map((u) => <option key={u.id} value={String(u.id)}>{u.label}</option>)}
                                            </select>
                                        </div>

                                        {/* Roles (multi) */}
                                        <div className="md:col-span-3">
                                            <label className="text-sm text-gray-700">Roles</label>
                                            <div className="mt-1 flex flex-wrap gap-2">
                                                {ROLES_UI.map((r) => {
                                                    const checked = editing.roles?.includes(r as Role);
                                                    return (
                                                        <label key={r} className={`inline-flex items-center gap-2 rounded-xl border px-3 py-1 text-sm ${checked ? "bg-black text-white" : ""}`}>
                                                            <input
                                                                type="checkbox"
                                                                className="h-4 w-4"
                                                                checked={checked}
                                                                onChange={(e) => {
                                                                    setEditing((s) => {
                                                                        const set = new Set((s?.roles ?? []) as Role[]);
                                                                        e.target.checked ? set.add(r as Role) : set.delete(r as Role);
                                                                        return { ...(s as FormAviso), roles: Array.from(set) };
                                                                    });
                                                                }}
                                                            />
                                                            {r}
                                                        </label>
                                                    );
                                                })}
                                            </div>
                                        </div>
                                    </div>
                                )}
                            </div>

                            {/* Adjunto */}
                            <div>
                                <label className="text-sm text-gray-700">Adjunto (PDF/imagen)</label>

                                {/* Link al adjunto actual si existe y no hay uno nuevo seleccionado */}
                                {(adjuntoUrl && !editing?.adjunto) && (
                                    <div className="mt-1 flex items-center gap-3 text-sm">
                                        <a
                                            href={adjuntoUrl}
                                            target="_blank"
                                            rel="noopener noreferrer"
                                            className="inline-flex items-center gap-2 rounded-lg border px-3 py-1 hover:bg-gray-50"
                                            title="Ver adjunto"
                                        >
                                            <svg className="h-4 w-4" viewBox="0 0 24 24" fill="none" stroke="currentColor">
                                                <path d="M4 4h16v16H4z" strokeWidth="1.5" />
                                                <path d="M8 4v16" strokeWidth="1.5" />
                                            </svg>
                                            Ver adjunto
                                        </a>
                                        <span className="text-gray-600 truncate max-w-[16rem]">{adjuntoName || filenameFromUrl(adjuntoUrl)}</span>
                                    </div>
                                )}

                                {/* Input para subir nuevo */}
                                <input
                                    type="file"
                                    className="mt-2 w-full rounded-xl border px-3 py-2 text-sm"
                                    onChange={(e) => onChangeAdjunto(e.target.files?.[0] ?? null)}
                                />

                                {/* Mostrar nombre del nuevo archivo si se seleccionó */}
                                {editing?.adjunto && (
                                    <div className="mt-1 text-xs text-gray-600">
                                        Nuevo archivo: <b>{adjuntoName || editing.adjunto.name}</b>
                                    </div>
                                )}

                                <div className="mt-2">
                                    <label className="inline-flex items-center gap-2 text-sm text-gray-700">
                                        <input
                                            type="checkbox"
                                            className="h-4 w-4"
                                            checked={removeAdj}
                                            onChange={(e) => {
                                                setRemoveAdj(e.target.checked);
                                                if (e.target.checked) {
                                                    // al quitar, limpiamos file y ocultamos link previo
                                                    setAdjuntoUrl(null);
                                                    onChangeAdjunto(null);
                                                }
                                            }}
                                            // habilitado si hay algo que quitar: url existente o file cargado
                                            disabled={(!editing?.id && !editing?.adjunto) && !adjuntoUrl}
                                            title="Quitar adjunto"
                                        />
                                        Quitar adjunto
                                    </label>
                                </div>
                            </div>

                            <div className="mt-2 flex justify-end gap-2">
                                <button type="button" className="rounded-xl border px-3 py-2 text-sm" onClick={resetFormState}>
                                    Cancelar
                                </button>
                                <button
                                    disabled={saving}
                                    className="inline-flex items-center gap-2 rounded-xl border px-3 py-2 text-sm transition hover:bg-black hover:text-white disabled:opacity-50"
                                >
                                    {saving && <Spinner />} Guardar
                                </button>
                            </div>
                        </form>
                    </div>
                </div>
            )}

            {/* Confirmación eliminar */}
            {confirmId !== null && (
                <div
                    className="fixed inset-0 z-50 grid place-items-center bg-black/40 p-4"
                    role="dialog"
                    aria-modal="true"
                    onKeyDown={(e) => e.key === "Escape" && setConfirmId(null)}
                >
                    <div className="w-full max-w-sm rounded-2xl bg-white p-5 shadow-lg">
                        <div className="flex items-center justify-between">
                            <h3 className="text-lg font-semibold">Eliminar aviso</h3>
                            <button className="rounded-full p-1 text-gray-500 hover:bg-gray-100" onClick={() => setConfirmId(null)} aria-label="Cerrar">✕</button>
                        </div>
                        <p className="mt-2 text-sm text-gray-600">
                            ¿Seguro que deseas eliminar <b>{avisoToDelete?.titulo}</b>? Esta acción no se puede deshacer.
                        </p>
                        <div className="mt-4 flex justify-end gap-2">
                            <button className="rounded-xl border px-3 py-2 text-sm" onClick={() => setConfirmId(null)}>
                                Cancelar
                            </button>
                            <button
                                className="inline-flex items-center gap-2 rounded-xl border px-3 py-2 text-sm text-red-600 hover:bg-red-50 disabled:opacity-50"
                                onClick={onDelete}
                                disabled={deleting}
                            >
                                {deleting && <Spinner />} Eliminar
                            </button>
                        </div>
                    </div>
                </div>
            )}
        </div>
    );
}
