export default function Contact() {
    return (
        <section
            id="contacto"
            role="region"
            aria-labelledby="contacto-title"
            className="scroll-mt-20 bg-slate-900 text-slate-100"
        >
            <div className="mx-auto max-w-6xl px-4 py-16">
                <div className="rounded-2xl border border-slate-700 bg-slate-800/60 p-8 shadow-md">
                    <h2 id="contacto-title" className="text-3xl font-bold text-sky-400">
                        Contacto
                    </h2>
                    <p
                        id="contacto-note"
                        className="mt-2 max-w-prose text-slate-300"
                    >
                        ¿Necesitas una demo o soporte? Completa el formulario y te respondemos.
                    </p>

                    <form
                        onSubmit={(e) => e.preventDefault()}
                        aria-describedby="contacto-note contacto-privacidad"
                        className="mt-6 grid gap-4 md:grid-cols-2"
                    >
                        {/* Honeypot */}
                        <div className="hidden">
                            <label htmlFor="company">Empresa</label>
                            <input id="company" name="company" autoComplete="off" tabIndex={-1} />
                        </div>

                        <div className="flex flex-col">
                            <label htmlFor="contact-name" className="mb-1 text-sm text-slate-300">
                                Nombre
                            </label>
                            <input
                                id="contact-name"
                                name="name"
                                autoComplete="name"
                                required
                                className="w-full rounded-xl border border-slate-600 bg-slate-900 px-4 py-3 text-slate-100 placeholder-slate-500 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-sky-600/40"
                                placeholder="Tu nombre"
                            />
                        </div>

                        <div className="flex flex-col">
                            <label htmlFor="contact-email" className="mb-1 text-sm text-slate-300">
                                Correo
                            </label>
                            <input
                                id="contact-email"
                                name="email"
                                type="email"
                                autoComplete="email"
                                required
                                className="w-full rounded-xl border border-slate-600 bg-slate-900 px-4 py-3 text-slate-100 placeholder-slate-500 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-sky-600/40"
                                placeholder="tucorreo@dominio.com"
                            />
                        </div>

                        <div className="md:col-span-2 flex flex-col">
                            <label htmlFor="contact-topic" className="mb-1 text-sm text-slate-300">
                                Motivo
                            </label>
                            <select
                                id="contact-topic"
                                name="topic"
                                defaultValue="demo"
                                className="w-full rounded-xl border border-slate-600 bg-slate-900 px-4 py-3 text-slate-100 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-sky-600/40"
                            >
                                <option value="demo">Demo</option>
                                <option value="soporte">Soporte</option>
                                <option value="consulta">Consulta general</option>
                            </select>
                        </div>

                        <div className="md:col-span-2 flex flex-col">
                            <label htmlFor="contact-message" className="mb-1 text-sm text-slate-300">
                                Mensaje
                            </label>
                            <textarea
                                id="contact-message"
                                name="message"
                                required
                                rows={5}
                                className="h-32 w-full rounded-xl border border-slate-600 bg-slate-900 px-4 py-3 text-slate-100 placeholder-slate-500 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-sky-600/40"
                                placeholder="Cuéntanos tu caso"
                            />
                        </div>

                        <p id="contacto-privacidad" className="md:col-span-2 text-xs text-slate-500">
                            Usamos tu correo solo para responderte. No compartimos tus datos.
                        </p>

                        <div className="md:col-span-2">
                            <button
                                type="submit"
                                className="rounded-xl bg-sky-500 px-4 py-3 text-white transition hover:bg-sky-600 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-sky-600/40 disabled:cursor-not-allowed disabled:opacity-60"
                            >
                                Enviar
                            </button>
                            <p aria-live="polite" className="sr-only">
                                Tu mensaje fue enviado.
                            </p>
                        </div>
                    </form>
                </div>
            </div>
        </section>
    );
}
