"use client";

import { Slider as SliderPrimitive } from "@base-ui/react/slider";

import { cn } from "@/lib/utils";

/**
 * Deslizador de un solo valor: riel de 6 px, perilla de 16 px con zona de
 * toque ampliada (44 px bajo 1024 px). `etiqueta` es obligatoria: es el
 * nombre accesible del control.
 */
function Slider({
  etiqueta,
  className,
  ...props
}: Omit<SliderPrimitive.Root.Props<number>, "children"> & { etiqueta: string }) {
  return (
    <SliderPrimitive.Root
      data-slot="slider"
      className={cn(
        "w-full touch-none select-none data-disabled:cursor-not-allowed data-disabled:opacity-50",
        className,
      )}
      {...props}
    >
      <SliderPrimitive.Control className="relative flex h-8 w-full items-center max-lg:h-11">
        <SliderPrimitive.Track className="relative h-1.5 w-full rounded-full bg-superficie-hundida">
          <SliderPrimitive.Indicator className="rounded-full bg-marca" />
          <SliderPrimitive.Thumb
            getAriaLabel={() => etiqueta}
            className="relative size-4 cursor-grab rounded-full border-2 border-marca bg-superficie transition-colors duration-150 ease-salida after:absolute after:-inset-2 data-dragging:cursor-grabbing max-lg:after:-inset-3.5"
          />
        </SliderPrimitive.Track>
      </SliderPrimitive.Control>
    </SliderPrimitive.Root>
  );
}

export { Slider };
