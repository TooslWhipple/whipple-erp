import { Button as ButtonPrimitive } from "@base-ui/react/button";
import { cva, type VariantProps } from "class-variance-authority";

import { cn } from "@/lib/utils";

const buttonVariants = cva(
  "group/button inline-flex shrink-0 cursor-pointer items-center justify-center gap-1.5 rounded-md border text-sm font-medium whitespace-nowrap transition-colors duration-150 ease-salida select-none disabled:pointer-events-none disabled:opacity-50 aria-disabled:pointer-events-none aria-disabled:opacity-50 [&_svg]:pointer-events-none [&_svg]:shrink-0 [&_svg:not([class*='size-'])]:size-4",
  {
    variants: {
      variant: {
        default:
          "border-transparent bg-marca text-marca-texto hover:bg-marca-hover aria-expanded:bg-marca-hover",
        outline:
          "border-borde-fuerte bg-superficie text-texto hover:bg-superficie-hundida aria-expanded:bg-superficie-hundida",
        secondary:
          "border-transparent bg-superficie-hundida text-texto hover:bg-borde aria-expanded:bg-borde",
        ghost:
          "border-transparent bg-transparent text-texto-secundario hover:bg-superficie-hundida hover:text-texto aria-expanded:bg-superficie-hundida aria-expanded:text-texto",
        destructive:
          "border-peligro bg-superficie text-peligro hover:bg-peligro-sutil aria-expanded:bg-peligro-sutil",
        link: "h-auto border-transparent px-0 text-marca underline-offset-4 hover:underline",
      },
      size: {
        default:
          "h-control px-3 has-data-[icon=inline-end]:pr-2.5 has-data-[icon=inline-start]:pl-2.5",
        xs: "h-6 gap-1 px-2 text-xs max-lg:h-11 [&_svg:not([class*='size-'])]:size-3.5",
        sm: "h-7 gap-1 px-2.5 text-xs max-lg:h-11 [&_svg:not([class*='size-'])]:size-3.5",
        lg: "h-9 px-4 max-lg:h-11",
        multilinea:
          "min-h-control h-auto justify-start px-3 py-1.5 text-left whitespace-normal",
        icon: "size-control",
        "icon-xs": "size-6 max-lg:size-11 [&_svg:not([class*='size-'])]:size-3.5",
        "icon-sm": "size-7 max-lg:size-11",
        "icon-lg": "size-9 max-lg:size-11",
      },
    },
    defaultVariants: {
      variant: "default",
      size: "default",
    },
  },
);

function Button({
  className,
  variant = "default",
  size = "default",
  ...props
}: ButtonPrimitive.Props & VariantProps<typeof buttonVariants>) {
  return (
    <ButtonPrimitive
      data-slot="button"
      className={cn(buttonVariants({ variant, size, className }))}
      {...props}
    />
  );
}

export { Button, buttonVariants };
