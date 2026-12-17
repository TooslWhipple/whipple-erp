"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { PanelLeftClose } from "lucide-react";

import { Button } from "@/components/ui/button";
import { Tooltip, TooltipContent, TooltipTrigger } from "@/components/ui/tooltip";
import { resolverRuta } from "@/nucleo/modulos/rutas";
import { cn } from "@/lib/utils";

import type { SeccionNavegacion } from "./navegacion";

/**
 * Panel de navegación (232 px): el nombre del módulo activo y sus pantallas.
 * La pantalla activa va en peso 600 sobre superficie hundida.
 */
export function PanelNavegacion({
  seccion,
  onPlegar,
  onNavegar,
}: {
  seccion: SeccionNavegacion | undefined;
  onPlegar?: () => void;
  onNavegar?: () => void;
}) {
  const ruta = usePathname();
  const actual = seccion ? resolverRuta(ruta, [seccion.modulo])?.item.ruta : undefined;
  return (
    <div className="flex h-full w-(--ancho-panel) shrink-0 flex-col border-r border-borde bg-superficie">
      <div className="flex h-12 shrink-0 items-center justify-between gap-2 border-b border-borde pr-2 pl-4">
        <span className="truncate text-sm font-semibold tracking-[-0.01em] text-texto">
          {seccion?.modulo.nombre ?? ""}
        </span>
        {onPlegar ? (
          <Tooltip>
            <TooltipTrigger
              render={
                <Button
                  variant="ghost"
                  size="icon-sm"
                  aria-label="Plegar panel"
                  onClick={onPlegar}
                />
              }
            >
              <PanelLeftClose aria-hidden />
            </TooltipTrigger>
            <TooltipContent side="right">Plegar panel · ⌘B</TooltipContent>
          </Tooltip>
        ) : null}
      </div>
      {seccion ? (
        <nav
          aria-label={`Pantallas de ${seccion.modulo.nombre}`}
          className="flex-1 overflow-y-auto p-2"
        >
          <ul className="space-y-0.5">
            {seccion.items.map((item) => {
              const activa = item.ruta === actual;
              const Icono = item.icono;
              return (
                <li key={item.ruta}>
                  <Link
                    href={item.ruta}
                    onClick={onNavegar}
                    aria-current={activa ? "page" : undefined}
                    className={cn(
                      "flex h-8 items-center gap-2.5 rounded-md px-2 text-sm transition-colors duration-150 ease-salida max-lg:h-11",
                      activa
                        ? "bg-superficie-hundida font-semibold text-texto"
                        : "text-texto-secundario hover:bg-superficie-hundida hover:text-texto",
                    )}
                  >
                    <Icono aria-hidden className="size-4 shrink-0" />
                    <span className="truncate">{item.etiqueta}</span>
                  </Link>
                </li>
              );
            })}
          </ul>
        </nav>
      ) : null}
    </div>
  );
}
