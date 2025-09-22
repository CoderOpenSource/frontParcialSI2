import { useEffect, useState } from "react";

type UserRole = "anon" | "admin" | "residente";

export default function Header({ role = "anon" as UserRole }) {
    const [open, setOpen] = useState(false);

    // Bloquea el scroll cuando el menú está abierto
    useEffect(() => {
        document.body.style.overflow = open ? "hidden" : "";
        return () => {
            document.body.style.overflow = "";
        };
    }, [open]);

    // Cierra con ESC
    useEffect(() => {
        const onKey = (e: KeyboardEvent) => e.key === "Escape" && setOpen(false);
        window.addEventListener("keydown", onKey);
        return () => window.removeEventListener("keydown", onKey);
    }, []);

    const adminLinks = [
        { href: "#finanzas", label: "Finanzas" },
        { href: "#reservas", label: "Reservas" },
        { href: "#seguridad", label: "Seguridad" },
        { href: "#mantenimiento", label: "Mantenimiento" },
        { href: "#reportes", label: "Reportes" },
    ];

    const publicLinks = [
        { href: "#features", label: "Funciones" },
        { href: "#beneficios", label: "Beneficios" },
        { href: "#contacto", label: "Contacto" },
    ];

    const links = role === "admin" ? adminLinks : publicLinks;

    const primaryCta =
        role === "admin"
            ? { href: "/panel", label: "Ir al Panel" }
            : role === "residente"
                ? { href: "/app", label: "Mi Condominio" }
                : { href: "/login", label: "Iniciar sesión" };

    return (
        <header className="sticky top-0 z-50 border-b border-slate-800 bg-slate-900 text-slate-100">
            {/* Skip link para accesibilidad */}
            <a
                href="#main"
                className="sr-only focus:not-sr-only focus:absolute focus:left-4 focus:top-2 focus:z-[60] rounded bg-sky-600 px-3 py-2 text-white"
            >
                Saltar al contenido
            </a>

            {/* Barra */}
            <div className="mx-auto flex h-14 max-w-6xl items-center justify-between px-4">
                {/* Marca */}
                <a
                    href="/"
                    className="group flex items-center gap-2 font-semibold"
                    aria-label="Ir al inicio"
                >
          <span className="grid h-8 w-8 place-content-center rounded-xl bg-sky-600 text-white transition group-hover:opacity-90">
            SC
          </span>
                    <span className="whitespace-nowrap transition group-hover:text-white">
            SmartCondo
          </span>
                </a>

                {/* Navegación desktop */}
                <nav className="hidden md:flex items-center gap-4 text-sm">
                    {links.map((it) => (
                        <a
                            key={it.href}
                            href={it.href}
                            className="rounded-lg px-2 py-1 text-slate-100 transition hover:text-white hover:bg-slate-800
                focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-sky-600/30"
                        >
                            {it.label}
                        </a>
                    ))}
                </nav>

                {/* CTA / Login desktop */}
                <div className="hidden md:flex">
                    <a
                        href={primaryCta.href}
                        className="rounded-xl border border-slate-300 px-3 py-2 text-sm text-slate-100 transition
              hover:bg-sky-500 hover:text-white focus-visible:outline-none
              focus-visible:ring-2 focus-visible:ring-sky-600/30"
                    >
                        {primaryCta.label}
                    </a>
                </div>

                {/* Botón móvil */}
                <button
                    onClick={() => setOpen((v) => !v)}
                    aria-label="Abrir menú"
                    aria-expanded={open}
                    aria-controls="mobile-menu"
                    className="md:hidden rounded-lg border border-slate-300 p-2 text-slate-100 transition hover:bg-slate-800
            focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-sky-600/30"
                >
                    <svg className="h-5 w-5" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2">
                        <path d="M4 6h16M4 12h16M4 18h16" />
                    </svg>
                </button>
            </div>

            {/* Overlay + menú móvil */}
            {open && (
                <>
                    <button
                        aria-hidden
                        onClick={() => setOpen(false)}
                        className="fixed inset-0 z-40 bg-black/50 md:hidden"
                        tabIndex={-1}
                    />
                    <div
                        id="mobile-menu"
                        className="fixed top-14 z-50 w-full border-t border-slate-700 bg-slate-900 md:hidden"
                    >
                        <div className="px-4 py-3 flex flex-col gap-2">
                            {links.map((it) => (
                                <a
                                    key={it.href}
                                    onClick={() => setOpen(false)}
                                    href={it.href}
                                    className="rounded-lg px-2 py-2 text-slate-100 transition hover:bg-slate-800 hover:text-white
                    focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-sky-600/30"
                                >
                                    {it.label}
                                </a>
                            ))}

                            <div className="pt-2">
                                <a
                                    href={primaryCta.href}
                                    onClick={() => setOpen(false)}
                                    className="block w-full rounded-xl border border-slate-300 px-3 py-2 text-center text-slate-100 transition
                    hover:bg-sky-500 hover:text-white focus-visible:outline-none
                    focus-visible:ring-2 focus-visible:ring-sky-600/30"
                                >
                                    {primaryCta.label}
                                </a>
                            </div>
                        </div>
                    </div>
                </>
            )}
        </header>
    );
}
