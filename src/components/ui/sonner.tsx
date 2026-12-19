"use client";

import { Toaster as SonnerToaster, type ToasterProps } from "sonner";

/**
 * Avisos abajo a la izquierda: las acciones del ERP se alinean a la derecha
 * (pie del panel de detalle, pie de los diálogos y de los formularios), y el
 * aviso de una acción no debe tapar la siguiente que aparece en ese mismo pie.
 * Quedan fuera de la navegación: el borde izquierdo se corre lo que mide el riel
 * (más el panel, si está visible), y nada fuera del cascarón o bajo 1024 px;
 * bajo 600 px sonner usa todo el ancho.
 */
function Toaster(props: ToasterProps) {
  return (
    <SonnerToaster
      position="bottom-left"
      offset={{ left: "calc(var(--ancho-navegacion) + 1rem)", bottom: "1rem" }}
      gap={8}
      toastOptions={{
        unstyled: true,
        classNames: {
          toast:
            "flex w-(--width) items-start gap-2.5 rounded-lg border border-borde bg-superficie-elevada p-3 text-sm text-texto shadow-flotante",
          title: "font-medium",
          description: "text-xs text-texto-secundario",
          icon: "mt-px [&_svg]:size-4",
          success: "[&_[data-icon]]:text-exito",
          error: "[&_[data-icon]]:text-peligro",
          warning: "[&_[data-icon]]:text-atencion",
          info: "[&_[data-icon]]:text-informacion",
          actionButton:
            "ml-auto h-7 shrink-0 rounded-md bg-marca px-2.5 text-xs font-medium text-marca-texto",
          cancelButton:
            "h-7 shrink-0 rounded-md bg-superficie-hundida px-2.5 text-xs font-medium text-texto",
        },
      }}
      {...props}
    />
  );
}

export { Toaster };
