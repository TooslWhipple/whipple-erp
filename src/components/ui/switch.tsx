"use client";

import { Switch as SwitchPrimitive } from "@base-ui/react/switch";

import { cn } from "@/lib/utils";

/** Interruptor de 32 × 18 px con zona de toque ampliada (44 px bajo 1024 px). */
function Switch({ className, ...props }: SwitchPrimitive.Root.Props) {
  return (
    <SwitchPrimitive.Root
      data-slot="switch"
      className={cn(
        "peer group/switch relative inline-flex h-[18px] w-8 shrink-0 cursor-pointer items-center rounded-full border border-transparent transition-colors duration-150 ease-salida after:absolute after:-inset-x-1 after:-inset-y-2 max-lg:after:-inset-y-3.5 data-checked:bg-marca data-unchecked:bg-borde-fuerte data-disabled:cursor-not-allowed data-disabled:opacity-50",
        className,
      )}
      {...props}
    >
      <SwitchPrimitive.Thumb
        data-slot="switch-thumb"
        className="pointer-events-none block size-3.5 rounded-full bg-superficie transition-transform duration-150 ease-salida data-checked:translate-x-[15px] data-unchecked:translate-x-px"
      />
    </SwitchPrimitive.Root>
  );
}

export { Switch };
