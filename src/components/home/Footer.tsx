export default function Footer() {
    const year = new Date().getFullYear();

    return (
        <footer
            role="contentinfo"
            className="border-t border-slate-700 bg-slate-900 text-slate-400"
        >
            <div className="mx-auto max-w-6xl px-4 py-6 text-sm">
                <div className="flex flex-wrap items-center justify-between gap-3">
                    {/* Lado izquierdo */}
                    <div className="flex items-center gap-3">
                        <span>© {year} SmartCondo</span>
                        <span className="hidden sm:inline text-slate-600">•</span>
                        <a
                            href="#top"
                            className="sm:hidden rounded-lg px-2 py-1 transition text-slate-400 hover:text-sky-400 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-sky-600/40"
                        >
                            Arriba ↑
                        </a>
                    </div>

                    {/* Navegación del pie */}
                    <nav aria-label="Enlaces del pie" className="flex items-center gap-3">
                        <a
                            href="#"
                            className="rounded-lg px-2 py-1 transition text-slate-400 hover:text-sky-400 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-sky-600/40"
                        >
                            Términos
                        </a>
                        <a
                            href="#"
                            className="rounded-lg px-2 py-1 transition text-slate-400 hover:text-sky-400 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-sky-600/40"
                        >
                            Privacidad
                        </a>
                        <a
                            href="#contacto"
                            className="hidden sm:inline rounded-lg px-2 py-1 transition text-slate-400 hover:text-sky-400 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-sky-600/40"
                        >
                            Contacto
                        </a>
                    </nav>
                </div>
            </div>
        </footer>
    );
}
