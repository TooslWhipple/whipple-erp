"use client";

import type { ReactNode } from "react";

import { MotivoDeshabilitado } from "@/components/shared";
import { Button } from "@/components/ui/button";

/* Piezas compartidas de las pantallas de personal. */

/** Motivo de las escrituras con la sucursal «Todas»: se opera en una sucursal. */
const ELIGE_UNA_SUCURSAL = "Elige una sucursal";

/** El motivo de deshabilitar una escritura cuando no hay sucursal elegida, o `undefined`. */
export function motivoSinSucursal(
  sucursalActivaId: string | null,
  porQue: string,
): string | undefined {
  return sucursalActivaId === null ? `${ELIGE_UNA_SUCURSAL}: ${porQue}` : undefined;
}

/** Un dato del detalle: etiqueta y valor en dos columnas (`<dl>` en rejilla). */
export function Dato({ etiqueta, children }: { etiqueta: string; children: ReactNode }) {
  return (
    <>
      <dt className="text-texto-secundario">{etiqueta}</dt>
      <dd className="min-w-0 break-words">{children}</dd>
    </>
  );
}

/** Botón que, deshabilitado por un motivo, lo muestra debajo y lo enlaza con `aria-describedby`. */
export function BotonConMotivo({
  id,
  motivo,
  pendiente = false,
  variant,
  size,
  onClick,
  children,
}: {
  /** Id del texto del motivo, único en la pantalla. */
  id: string;
  motivo: string | undefined;
  pendiente?: boolean;
  variant?: "default" | "outline" | "destructive";
  size?: "default" | "sm";
  onClick: () => void;
  children: ReactNode;
}) {
  return (
    <div className="flex flex-col items-end gap-1">
      <Button
        variant={variant}
        size={size}
        disabled={motivo !== undefined || pendiente}
        aria-describedby={motivo ? id : undefined}
        onClick={onClick}
      >
        {children}
      </Button>
      {motivo ? <MotivoDeshabilitado id={id} motivo={motivo} /> : null}
    </div>
  );
}
