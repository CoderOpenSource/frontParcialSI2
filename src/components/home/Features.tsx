type Item = { icon: string; title: string; desc: string };

const items: Item[] = [
    { icon: "💰", title: "Finanzas", desc: "Pagos en línea de expensas, historial y predicción de morosidad." },
    { icon: "🏊", title: "Reservas", desc: "Áreas comunes con horarios, tarifas y confirmaciones en tiempo real." },
    { icon: "🔒", title: "Seguridad con IA", desc: "Reconocimiento facial, lectura de placas y detección de anomalías." },
    { icon: "🛠️", title: "Mantenimiento", desc: "Órdenes de trabajo, tareas preventivas y control de costos." },
    { icon: "📊", title: "Reportes", desc: "Indicadores financieros, seguridad y uso de espacios en dashboards visuales." },
    { icon: "📢", title: "Comunicación", desc: "Avisos generales y notificaciones push directas a residentes." },
];

export default function Features() {
    return (
        <section
            id="features"
            aria-labelledby="features-title"
            className="scroll-mt-20 bg-slate-900 text-slate-100"
        >
            <div className="mx-auto max-w-6xl px-4 py-16">
                <h2
                    id="features-title"
                    className="text-3xl font-bold text-sky-400"
                >
                    Funciones clave
                </h2>
                <p className="mt-2 max-w-prose text-slate-300">
                    Todo lo necesario para administrar tu condominio de forma centralizada y segura.
                </p>

                <ul className="mt-10 grid grid-cols-1 items-stretch gap-6 sm:grid-cols-2 lg:grid-cols-3">
                    {items.map((it) => (
                        <li key={it.title} className="h-full">
                            <article
                                className="group h-full rounded-2xl border border-slate-700 bg-slate-800/60 p-6 shadow-sm transition
                  hover:border-sky-500 hover:shadow-md focus-within:shadow-md"
                            >
                                <div
                                    className="text-4xl transition-transform duration-200 group-hover:scale-110 motion-reduce:transition-none"
                                    aria-hidden
                                >
                                    {it.icon}
                                </div>
                                <h3 className="mt-3 font-semibold text-slate-100 group-hover:text-sky-400">
                                    {it.title}
                                </h3>
                                <p className="mt-1 text-sm text-slate-400">{it.desc}</p>
                            </article>
                        </li>
                    ))}
                </ul>
            </div>
        </section>
    );
}
