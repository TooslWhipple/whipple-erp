"use client";

import type { ReactNode } from "react";

import {
  Sheet,
  SheetContent,
  SheetDescription,
  SheetFooter,
  SheetHeader,
  SheetTitle,
} from "@/components/ui/sheet";

/**
 * Inspector lateral de 480 px (todo el ancho bajo 1024 px): encabezado con
 * título, estado y cerrar; secciones; y un pie fijo con las acciones.
 */
export function PanelDetalle({
  abierto,
  onCerrar,
  titulo,
  subtitulo,
  estado,
  secciones,
  acciones,
}: {
  abierto: boolean;
  onCerrar: () => void;
  titulo: string;
  subtitulo?: ReactNode;
  estado?: ReactNode;
  secciones: readonly { titulo: string; contenido: ReactNode }[];
  acciones?: ReactNode;
}) {
  return (
    <Sheet
      open={abierto}
      onOpenChange={(abrir) => {
        if (!abrir) onCerrar();
      }}
    >
      <SheetContent side="right">
        <SheetHeader>
          <div className="flex flex-wrap items-center gap-2">
            <SheetTitle>{titulo}</SheetTitle>
            {estado}
          </div>
          {subtitulo ? (
            <SheetDescription>{subtitulo}</SheetDescription>
          ) : (
            <SheetDescription className="sr-only">Detalle de {titulo}</SheetDescription>
          )}
        </SheetHeader>
        <div className="flex-1 space-y-6 overflow-y-auto px-5 py-5">
          {secciones.map((seccion) => (
            <section key={seccion.titulo} className="space-y-2.5">
              <h3 className="text-xs font-medium text-texto-secundario">
                {seccion.titulo}
              </h3>
              <div className="text-sm text-texto">{seccion.contenido}</div>
            </section>
          ))}
        </div>
        {acciones ? <SheetFooter>{acciones}</SheetFooter> : null}
      </SheetContent>
    </Sheet>
  );
}
