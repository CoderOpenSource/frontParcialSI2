import { useEffect, useState } from "react";

export default function Hero() {
    const phrases = [
        "Administración inteligente de condominios",
        "Finanzas, seguridad con IA y reservas",
    ];

    const [text, setText] = useState("");
    const [index, setIndex] = useState(0);
    const [subIndex, setSubIndex] = useState(0);
    const [deleting, setDeleting] = useState(false);

    useEffect(() => {
        if (index === phrases.length) return;

        const current = phrases[index];

        // Velocidad de tipeo y borrado
        const timeout = setTimeout(() => {
            if (!deleting) {
                setText(current.substring(0, subIndex + 1));
                setSubIndex(subIndex + 1);

                if (subIndex + 1 === current.length) {
                    setDeleting(true);
                }
            } else {
                setText(current.substring(0, subIndex - 1));
                setSubIndex(subIndex - 1);

                if (subIndex === 0) {
                    setDeleting(false);
                    setIndex((prev) => (prev + 1) % phrases.length);
                }
            }
        }, deleting ? 80 : 120);

        return () => clearTimeout(timeout);
    }, [subIndex, deleting, index, phrases]);

    return (
        <section className="bg-gradient-to-b from-slate-900 via-slate-800 to-slate-900 text-slate-100 scroll-mt-20">
            <div className="mx-auto grid max-w-6xl grid-cols-1 items-center gap-10 px-4 py-16 md:py-24 lg:grid-cols-2">
                <div>
                    <h1 className="text-4xl font-bold leading-tight md:text-5xl">
                        <span className="text-sky-400">{text}</span>
                        <span className="animate-pulse">|</span>
                    </h1>

                    <p className="mt-4 text-slate-300 md:text-lg">
                        Plataforma web para la administración y app móvil para residentes.
                        Gestiona expensas y pagos en línea, reservas de áreas comunes,
                        mantenimiento y seguridad con visión artificial (reconocimiento
                        facial, lectura de placas y alertas de incidentes).
                    </p>

                    <div className="mt-6 flex flex-wrap gap-3">
                        <a
                            href="/login"
                            className="rounded-xl bg-sky-500 px-4 py-3 text-white transition hover:bg-sky-600"
                        >
                            Entrar
                        </a>
                        <a
                            href="#features"
                            className="rounded-xl border border-sky-400 px-4 py-3 text-sky-300 transition hover:bg-sky-500 hover:text-white"
                        >
                            Ver funciones
                        </a>
                        <a
                            href="/app"
                            className="rounded-xl border border-slate-600 px-4 py-3 text-slate-200 transition hover:bg-slate-700 hover:text-white"
                        >
                            App de residentes
                        </a>
                    </div>

                    <ul className="mt-4 list-disc pl-5 text-sm text-slate-400">
                        <li>Pagos y morosidad con reportes en tiempo real</li>
                        <li>Reservas de áreas con reglas, horarios y cobros</li>
                        <li>Seguridad con IA: facial, placas y alertas</li>
                        <li>Mantenimiento preventivo y órdenes de trabajo</li>
                    </ul>
                </div>

                <div className="relative">
                    <div className="card aspect-video w-full rounded-2xl border border-slate-700 bg-slate-800 p-4 shadow-lg grid place-content-center text-center">
                        <img
                            src="https://res.cloudinary.com/dn7tesj68/image/upload/v1757448610/pngwing.com_10_iqs0lb.png"
                            alt="Ilustración de condominio inteligente"
                            className="mx-auto h-32 w-auto object-contain"
                        />
                        <p className="mt-2 text-sm text-slate-400">
                            Ejemplo: Panel de accesos, morosidad y reservas
                        </p>
                    </div>
                </div>
            </div>
        </section>
    );
}
