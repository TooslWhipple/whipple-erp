"use client";

import { Toaster as SonnerToaster, type ToasterProps } from "sonner";

function Toaster(props: ToasterProps) {
  return (
    <SonnerToaster
      position="bottom-right"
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
