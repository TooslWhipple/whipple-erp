import * as React from "react";
import { Input as InputPrimitive } from "@base-ui/react/input";

import { cn } from "@/lib/utils";

/** Clases comunes de los campos de texto: alto de control, borde fuerte y radio de 6 px. */
const clasesCampo =
  "w-full min-w-0 rounded-md border border-borde-fuerte bg-superficie px-2.5 text-sm text-texto transition-colors duration-150 ease-salida placeholder:text-texto-terciario hover:border-texto-terciario disabled:cursor-not-allowed disabled:bg-superficie-hundida disabled:opacity-60 aria-invalid:border-peligro";

function Input({ className, type, ...props }: React.ComponentProps<"input">) {
  return (
    <InputPrimitive
      type={type}
      data-slot="input"
      className={cn(
        clasesCampo,
        "h-control py-1 file:mr-2 file:inline-flex file:h-6 file:border-0 file:bg-transparent file:text-sm file:font-medium file:text-texto",
        className,
      )}
      {...props}
    />
  );
}

export { Input, clasesCampo };
