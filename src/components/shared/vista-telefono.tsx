import type { ReactNode } from "react";

/** Marco con proporción de teléfono y encabezado, para las «apps» del ERP. Solo presentación. */
export function VistaTelefono({
  titulo,
  children,
}: {
  titulo: string;
  children: ReactNode;
}) {
  return (
    <div className="mx-auto flex aspect-[9/19] w-full max-w-[320px] flex-col overflow-hidden rounded-[2rem] border-4 border-texto/80 bg-fondo shadow-flotante">
      <header className="flex shrink-0 items-center justify-center border-b border-borde bg-superficie px-4 pt-5 pb-3">
        <h3 className="truncate text-sm font-semibold text-texto">{titulo}</h3>
      </header>
      <div className="flex-1 space-y-3 overflow-y-auto p-4 text-sm text-texto">
        {children}
      </div>
    </div>
  );
}
