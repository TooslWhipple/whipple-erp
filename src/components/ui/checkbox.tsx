"use client";

import { Checkbox as CheckboxPrimitive } from "@base-ui/react/checkbox";
import { CheckIcon, MinusIcon } from "lucide-react";

import { cn } from "@/lib/utils";

/**
 * Casilla de 16 px con zona de toque ampliada por un pseudo-elemento: 32 px en
 * escritorio y 44 px bajo 1024 px.
 */
function Checkbox({ className, ...props }: CheckboxPrimitive.Root.Props) {
  return (
    <CheckboxPrimitive.Root
      data-slot="checkbox"
      className={cn(
        "peer relative flex size-4 shrink-0 cursor-pointer items-center justify-center rounded-md border border-borde-fuerte bg-superficie text-marca-texto transition-colors duration-150 ease-salida after:absolute after:-inset-2 hover:border-texto-terciario disabled:cursor-not-allowed disabled:opacity-50 aria-invalid:border-peligro data-indeterminate:border-marca data-indeterminate:bg-marca max-lg:after:-inset-3.5 data-checked:border-marca data-checked:bg-marca",
        className,
      )}
      {...props}
    >
      <CheckboxPrimitive.Indicator
        data-slot="checkbox-indicator"
        className="grid place-content-center text-current [&>svg]:size-3 [&>svg]:stroke-3"
        render={(props, state) => (
          <span {...props}>{state.indeterminate ? <MinusIcon /> : <CheckIcon />}</span>
        )}
      />
    </CheckboxPrimitive.Root>
  );
}

export { Checkbox };
