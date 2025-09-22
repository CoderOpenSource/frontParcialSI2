export default function HowItWorks() {
    const steps = [
        "El administrador registra torres, unidades y usuarios asociados.",
        "Los residentes pagan expensas y reservan áreas comunes desde la app.",
        "Las cámaras con IA verifican accesos y generan alertas automáticas.",
        "El sistema centralizado produce reportes financieros y de seguridad.",
    ];

    return (
        <section
            id="oficinas"
            aria-labelledby="how-title"
            role="region"
            className="scroll-mt-20 bg-slate-900 text-slate-100"
        >
            <div className="mx-auto max-w-7xl px-4 py-16">
                <h2 id="how-title" className="text-3xl font-bold text-sky-400">
                    Cómo funciona SmartCondo
                </h2>

                {/* Timeline visual en md+ */}
                <div className="relative mt-8">
                    <div
                        className="hidden md:block absolute left-1/2 top-0 h-full w-px -translate-x-1/2 bg-slate-700"
                        aria-hidden
                    />

                    <ol
                        className="grid gap-6 md:grid-cols-2 md:gap-8"
                        aria-describedby="how-note"
                    >
                        {steps.map((t, i) => (
                            <li key={i}>
                                <article
                                    tabIndex={0}
                                    className="flex items-start gap-3 rounded-2xl border border-slate-700 bg-slate-800/60 p-6 transition hover:border-sky-500 hover:shadow-md focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-sky-600/30"
                                    aria-label={`Paso ${i + 1}: ${t}`}
                                >
                  <span
                      aria-hidden
                      className="grid h-8 w-8 place-content-center rounded-lg bg-sky-600 text-sm font-bold text-white shadow-sm"
                  >
                    {i + 1}
                  </span>
                                    <p className="text-slate-300">{t}</p>
                                </article>
                            </li>
                        ))}
                    </ol>

                    <p id="how-note" className="sr-only">
                        La lista está ordenada; sigue los pasos del 1 al 4.
                    </p>
                </div>
            </div>
        </section>
    );
}
