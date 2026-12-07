import type { ReactNode } from "react";

/**
 * Fila de etiqueta y cifra alineada a la derecha. Con `fuerte` cierra un bloque
 * de cifras: lleva filete superior y la etiqueta en negritas.
 */
export function Renglon({
  etiqueta,
  children,
  fuerte,
}: {
  etiqueta: string;
  children: ReactNode;
  fuerte?: boolean;
}) {
  return (
    <div
      className={
        fuerte
          ? "flex items-baseline justify-between gap-3 border-t border-borde pt-2 text-sm font-semibold"
          : "flex items-baseline justify-between gap-3 text-sm"
      }
    >
      <span className={fuerte ? "text-texto" : "text-texto-secundario"}>{etiqueta}</span>
      <span className={fuerte ? "tabular-nums" : "font-medium tabular-nums"}>
        {children}
      </span>
    </div>
  );
}
