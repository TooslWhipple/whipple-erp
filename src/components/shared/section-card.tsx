import type { ReactNode } from "react";

import { cn } from "@/lib/utils";

/** Bloque con borde y título opcional; dentro van gráficas, formularios o listas. */
export function SectionCard({
  titulo,
  extra,
  children,
  sinPadding,
}: {
  titulo?: ReactNode;
  extra?: ReactNode;
  children: ReactNode;
  sinPadding?: boolean;
}) {
  return (
    <section className="flex min-w-0 flex-col rounded-lg border border-borde bg-superficie">
      {titulo || extra ? (
        <header className="flex min-h-12 items-center justify-between gap-3 border-b border-borde px-4 py-2">
          {titulo ? (
            <h2 className="text-base font-semibold tracking-[-0.01em] text-texto">
              {titulo}
            </h2>
          ) : (
            <span />
          )}
          {extra ? <div className="flex items-center gap-2">{extra}</div> : null}
        </header>
      ) : null}
      <div className={cn("min-w-0 flex-1", !sinPadding && "p-4")}>{children}</div>
    </section>
  );
}
