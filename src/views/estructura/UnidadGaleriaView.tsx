// src/views/estructura/UnidadGaleriaView.tsx
import { useCallback, useEffect, useMemo, useState } from "react";
import { toast } from "sonner";
import {
    listBloquesLite,
    listPisosByBloqueLite,
    listUnidades,
    listUnidadFotos,
    createUnidadFoto,
    updateUnidadFoto,
    deleteUnidadFoto,
    type Unidad,
    type UnidadFoto,
} from "../../services/estructura";

const Spinner = () => (
    <svg className="h-4 w-4 animate-spin" viewBox="0 0 24 24">
        <circle className="opacity-25" cx="12" cy="12" r="10" stroke="currentColor" strokeWidth="4" />
        <path className="opacity-75" fill="currentColor" d="M4 12a8 8 0 0 1 8-8v4a4 4 0 0 0-4 4H4z" />
    </svg>
);

type Option = { id: number | string; label: string };

export default function UnidadGaleriaView() {
    // -------- Filtro: BLOQUE --------
    const [bloques, setBloques] = useState<Option[]>([]);
    const [bloqueId, setBloqueId] = useState<number | string | "">("");
    const [loadingBloques, setLoadingBloques] = useState(false);

    // -------- Cascada: PISOS del bloque --------
    const [pisos, setPisos] = useState<Option[]>([]);
    const [pisoId, setPisoId] = useState<number | string | "">(""); // 👈 filtro por piso

    // -------- Unidades (del bloque; luego filtramos por piso) --------
    const [unidadesAll, setUnidadesAll] = useState<Unidad[]>([]);
    const [loadingUnidades, setLoadingUnidades] = useState(false);

    // -------- Unidad seleccionada --------
    const [unidadId, setUnidadId] = useState<number | string | "">("");

    // -------- Fotos de la unidad --------
    const [fotos, setFotos] = useState<UnidadFoto[]>([]);
    const [loadingFotos, setLoadingFotos] = useState(false);

    // -------- Upload simple --------
    const [file, setFile] = useState<File | null>(null);
    const [caption, setCaption] = useState("");

    // -------- Lightbox --------
    const [imageModalUrl, setImageModalUrl] = useState<string | null>(null);
    const openImage = (url?: string | null) => url && setImageModalUrl(url);
    const closeImage = () => setImageModalUrl(null);

    // ====== Cargar bloques ======
    const loadBloques = useCallback(async () => {
        try {
            setLoadingBloques(true);
            const opts = await listBloquesLite();
            setBloques(opts);
        } catch (e: any) {
            toast.error(e?.message || "No se pudieron cargar bloques");
        } finally {
            setLoadingBloques(false);
        }
    }, []);
    useEffect(() => { loadBloques(); }, [loadBloques]);

    // ====== Cuando cambia el bloque: cargar pisos y unidades (todas las del bloque) ======
    useEffect(() => {
        const loadPisosYUnidades = async () => {
            setPisos([]);
            setPisoId("");       // reset filtro piso
            setUnidadesAll([]);
            setUnidadId("");
            setFotos([]);
            if (!bloqueId) return;
            try {
                const pisosOpts = await listPisosByBloqueLite(bloqueId as number | string);
                setPisos(pisosOpts);

                setLoadingUnidades(true);
                const all: Unidad[] = [];
                for (const p of pisosOpts) {
                    const { items } = await listUnidades({ piso: p.id, pageSize: 200, ordering: "numero" });
                    all.push(...items);
                }
                setUnidadesAll(all);
                // preselección: si hay filtro de piso aún vacío, tomo la primera unidad del bloque
                if (all.length) setUnidadId(all[0].id);
            } catch (e: any) {
                toast.error(e?.message || "No se pudieron cargar unidades del bloque");
            } finally {
                setLoadingUnidades(false);
            }
        };
        loadPisosYUnidades();
    }, [bloqueId]);

    // ====== Derivar unidades según filtro de PISO ======
    const unidades = useMemo(() => {
        if (!pisoId) return unidadesAll;
        return unidadesAll.filter(u => String(u.piso) === String(pisoId));
    }, [unidadesAll, pisoId]);

    // Si cambia el filtro de piso, auto-seleccionar la primera unidad disponible
    useEffect(() => {
        if (!unidades.length) {
            setUnidadId("");
        } else if (!unidades.some(u => String(u.id) === String(unidadId))) {
            setUnidadId(unidades[0].id);
        }
    }, [pisoId, unidades, unidadId]);

    // ====== Cargar fotos de la unidad ======
    const loadFotos = useCallback(async () => {
        setFotos([]);
        if (!unidadId) return;
        try {
            setLoadingFotos(true);
            const { items } = await listUnidadFotos({ unidad: unidadId as number | string, ordering: "orden", pageSize: 300 });
            setFotos(items);
        } catch (e: any) {
            toast.error(e?.message || "No se pudieron cargar fotos");
        } finally {
            setLoadingFotos(false);
        }
    }, [unidadId]);
    useEffect(() => { loadFotos(); }, [loadFotos]);

    const unidadSel = useMemo(() => unidadesAll.find(u => String(u.id) === String(unidadId)), [unidadesAll, unidadId]);

    // ====== Acciones: subir / renombrar / eliminar / reordenar ======
    const onUpload = async () => {
        if (!unidadId || !file) {
            toast.error("Selecciona una unidad y una imagen.");
            return;
        }
        const prom = createUnidadFoto({
            unidad: unidadId as number | string,
            image: file,
            caption: caption.trim() || undefined,
            orden: fotos.length,
        });
        toast.promise(prom, { loading: "Subiendo imagen…", success: "Imagen subida", error: "Error al subir" });
        await prom;
        setFile(null);
        setCaption("");
        await loadFotos();
    };

    const onRename = async (f: UnidadFoto, newCaption: string) => {
        const prom = updateUnidadFoto(f.id, { caption: newCaption }, { partial: true });
        toast.promise(prom, { loading: "Guardando…", success: "Actualizado", error: "Error al actualizar" });
        await prom;
        setFotos(prev => prev.map(x => x.id === f.id ? { ...x, caption: newCaption } : x));
    };

    const onDelete = async (f: UnidadFoto) => {
        const prom = deleteUnidadFoto(f.id);
        toast.promise(prom, { loading: "Eliminando…", success: "Eliminada", error: "Error al eliminar" });
        await prom;
        await loadFotos();
    };

    const move = async (idx: number, dir: -1 | 1) => {
        const nextIdx = idx + dir;
        if (nextIdx < 0 || nextIdx >= fotos.length) return;
        const prev = [...fotos];
        const a = prev[idx], b = prev[nextIdx];
        const aNew = { ...a, orden: nextIdx };
        const bNew = { ...b, orden: idx };
        const temp = [...prev];
        temp[idx] = bNew; temp[nextIdx] = aNew;
        setFotos(temp);
        try {
            await Promise.all([
                updateUnidadFoto(a.id, { orden: nextIdx }, { partial: true }),
                updateUnidadFoto(b.id, { orden: idx }, { partial: true }),
            ]);
            await loadFotos();
        } catch {
            toast.error("No se pudo reordenar");
            setFotos(prev);
        }
    };

    return (
        <div className="mt-6 space-y-4">
            <div className="flex flex-col gap-3 sm:flex-row sm:items-end sm:justify-between">
                {/* Filtros: BLOQUE y PISO */}
                <div className="flex flex-wrap items-center gap-2">
                    <select
                        className="w-56 rounded-2xl border px-3 py-2 text-sm outline-none focus:ring-2 focus:ring-black/10"
                        value={bloqueId}
                        onChange={(e) => setBloqueId(e.target.value === "" ? "" : Number(e.target.value))}
                        title="Filtrar por bloque"
                    >
                        <option value="">{loadingBloques ? "Cargando…" : "— Selecciona un bloque —"}</option>
                        {bloques.map(b => <option key={b.id} value={String(b.id)}>{b.label}</option>)}
                    </select>

                    <select
                        className="w-56 rounded-2xl border px-3 py-2 text-sm outline-none focus:ring-2 focus:ring-black/10 disabled:opacity-50"
                        value={pisoId}
                        onChange={(e) => setPisoId(e.target.value === "" ? "" : Number(e.target.value))}
                        disabled={!bloqueId || !pisos.length}
                        title="Filtrar por piso"
                    >
                        {!bloqueId
                            ? <option value="">Selecciona un bloque primero…</option>
                            : !pisos.length
                                ? <option value="">No hay pisos</option>
                                : <>
                                    <option value="">— Todos los pisos —</option>
                                    {pisos.map(p => <option key={p.id} value={String(p.id)}>{p.label}</option>)}
                                </>
                        }
                    </select>

                    {/* Unidad (derivada del filtro anterior) */}
                    <select
                        className="w-64 rounded-2xl border px-3 py-2 text-sm outline-none focus:ring-2 focus:ring-black/10 disabled:opacity-50"
                        disabled={!bloqueId || loadingUnidades || !unidades.length}
                        value={unidadId}
                        onChange={(e) => setUnidadId(e.target.value === "" ? "" : Number(e.target.value))}
                        title="Unidad"
                    >
                        {!bloqueId
                            ? <option value="">Selecciona un bloque…</option>
                            : loadingUnidades
                                ? <option value="">Cargando unidades…</option>
                                : !unidades.length
                                    ? <option value="">No hay unidades</option>
                                    : <>
                                        <option value="">— Selecciona una unidad —</option>
                                        {unidades.map(u => (
                                            <option key={u.id} value={String(u.id)}>
                                                {u.numero} · {u.piso_nombre ?? `Piso ${u.piso}`} {u.bloque_nombre ? `· ${u.bloque_nombre}` : ""}
                                            </option>
                                        ))}
                                    </>
                        }
                    </select>
                </div>

                {/* Upload simple */}
                <div className="flex items-center gap-2">
                    <input
                        type="file"
                        accept="image/*"
                        className="w-56 rounded-2xl border px-3 py-2 text-sm"
                        onChange={(e) => setFile(e.target.files?.[0] ?? null)}
                        disabled={!unidadId}
                        title={!unidadId ? "Selecciona una unidad" : "Subir imagen"}
                    />
                    <input
                        type="text"
                        className="w-56 rounded-2xl border px-3 py-2 text-sm"
                        placeholder="Caption (opcional)"
                        value={caption}
                        onChange={(e) => setCaption(e.target.value)}
                        disabled={!unidadId}
                    />
                    <button
                        className="rounded-2xl border px-3 py-2 text-sm hover:bg-black hover:text-white disabled:opacity-50"
                        onClick={onUpload}
                        disabled={!unidadId || !file}
                    >
                        Subir
                    </button>
                </div>
            </div>

            {/* Header de contexto */}
            <div className="text-sm text-gray-600">
                {bloqueId ? (
                    unidadSel
                        ? <>Unidad <b>{unidadSel.numero}</b> – {unidadSel.piso_nombre ?? `Piso ${unidadSel.piso}`} {unidadSel.bloque_nombre ? `· ${unidadSel.bloque_nombre}` : ""}</>
                        : <>Selecciona una unidad para ver su galería.</>
                ) : <>Filtra por bloque para comenzar.</>}
            </div>

            {/* Grid de fotos */}
            <div className="mt-2">
                {!unidadId ? (
                    <div className="rounded-2xl border p-6 text-sm text-gray-600">Sin unidad seleccionada.</div>
                ) : loadingFotos ? (
                    <div className="flex items-center gap-2 text-sm text-gray-500"><Spinner /> Cargando fotos…</div>
                ) : fotos.length === 0 ? (
                    <div className="rounded-2xl border p-6 text-sm text-gray-600">Esta unidad no tiene fotos. ¡Sube la primera!</div>
                ) : (
                    <div className="grid grid-cols-2 gap-3 sm:grid-cols-3 md:grid-cols-4">
                        {fotos.map((f, idx) => (
                            <FotoCard
                                key={f.id}
                                foto={f}
                                index={idx}
                                canUp={idx > 0}
                                canDown={idx < fotos.length - 1}
                                onUp={() => move(idx, -1)}
                                onDown={() => move(idx, +1)}
                                onRename={onRename}
                                onDelete={() => onDelete(f)}
                                onOpenImage={() => openImage(f.image)}   // 👈 abrir lightbox
                            />
                        ))}
                    </div>
                )}
            </div>

            {/* Lightbox */}
            {imageModalUrl && (
                <div
                    className="fixed inset-0 z-50 flex items-center justify-center bg-black/80 p-4"
                    role="dialog"
                    aria-modal="true"
                    onClick={closeImage}
                    onKeyDown={(e) => e.key === "Escape" && closeImage()}
                >
                    <img
                        src={imageModalUrl}
                        alt="foto"
                        className="max-h-[85vh] max-w-[90vw] rounded-xl shadow-2xl"
                        onClick={(e) => e.stopPropagation()}
                    />
                    <button
                        className="absolute right-4 top-4 rounded-full bg-white/10 p-2 text-white backdrop-blur hover:bg-white/20"
                        onClick={closeImage}
                        aria-label="Cerrar imagen"
                    >
                        ✕
                    </button>
                </div>
            )}
        </div>
    );
}

/* =============== Item Foto =============== */
function FotoCard({
                      foto,
                      index,
                      canUp,
                      canDown,
                      onUp,
                      onDown,
                      onRename,
                      onDelete,
                      onOpenImage,
                  }: {
    foto: UnidadFoto;
    index: number;
    canUp: boolean;
    canDown: boolean;
    onUp: () => void;
    onDown: () => void;
    onRename: (f: UnidadFoto, newCaption: string) => Promise<void> | void;
    onDelete: () => Promise<void> | void;
    onOpenImage: () => void;
}) {
    const [edit, setEdit] = useState(false);
    const [txt, setTxt] = useState(foto.caption ?? "");

    const save = async () => {
        await onRename(foto, txt.trim());
        setEdit(false);
    };

    return (
        <div className="rounded-2xl border p-2">
            <button
                type="button"
                className="aspect-video w-full overflow-hidden rounded-xl bg-gray-50 focus:outline-none focus:ring-2 focus:ring-black/10"
                onClick={onOpenImage}                                 // 👈 click abre lightbox
                title={foto.image ? "Ver imagen" : "Sin imagen"}
            >
                {foto.image ? (
                    <img src={foto.image} alt={foto.caption ?? `Foto ${index + 1}`} className="h-full w-full object-cover" />
                ) : (
                    <div className="flex h-full w-full items-center justify-center text-xs text-gray-400">Sin imagen</div>
                )}
            </button>

            <div className="mt-2 flex items-center justify-between gap-2">
                <div className="flex items-center gap-1">
                    <button
                        className="rounded-lg border px-2 py-1 text-xs disabled:opacity-40"
                        onClick={onUp}
                        disabled={!canUp}
                        title="Subir"
                    >↑</button>
                    <button
                        className="rounded-lg border px-2 py-1 text-xs disabled:opacity-40"
                        onClick={onDown}
                        disabled={!canDown}
                        title="Bajar"
                    >↓</button>
                </div>
                <div className="text-[10px] text-gray-500">#{foto.orden}</div>
            </div>

            <div className="mt-2">
                {edit ? (
                    <div className="flex items-center gap-2">
                        <input
                            className="w-full rounded-xl border px-2 py-1 text-sm outline-none focus:ring-2 focus:ring-black/10"
                            value={txt}
                            onChange={(e) => setTxt(e.target.value)}
                            placeholder="Descripción…"
                            maxLength={200}
                        />
                        <button className="rounded-lg border px-2 py-1 text-xs" onClick={() => setEdit(false)}>Cancelar</button>
                        <button className="rounded-lg border px-2 py-1 text-xs hover:bg-black hover:text-white" onClick={save}>Guardar</button>
                    </div>
                ) : (
                    <div className="flex items-center justify-between gap-2">
                        <div className="line-clamp-2 text-sm text-gray-700">{foto.caption || <span className="text-gray-400">Sin descripción</span>}</div>
                        <button className="rounded-lg border px-2 py-1 text-xs" onClick={() => setEdit(true)}>Editar</button>
                    </div>
                )}
            </div>

            <div className="mt-2 flex justify-end">
                <button className="rounded-lg border px-2 py-1 text-xs text-red-600 hover:bg-red-50" onClick={onDelete}>
                    Eliminar
                </button>
            </div>
        </div>
    );
}
