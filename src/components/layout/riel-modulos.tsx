"use client";

import Image from "next/image";
import Link from "next/link";

import { Separator } from "@/components/ui/separator";
import { Tooltip, TooltipContent, TooltipTrigger } from "@/components/ui/tooltip";
import { useConfiguracion } from "@/nucleo/modulos/configuracion";
import type { IdModulo } from "@/nucleo/modulos/tipos";
import { cn } from "@/lib/utils";

import { MenuUsuario } from "./menu-usuario";
import { gruposPorArea, type SeccionNavegacion } from "./navegacion";

/**
 * Riel de módulos (56 px): la marca arriba, un icono por módulo visible,
 * agrupados por área con un separador entre grupos, y el avatar abajo. El
 * módulo activo lleva una barra del color de marca y fondo sutil.
 */
export function RielModulos({
  secciones,
  moduloActivo,
  onNavegar,
  contadores,
}: {
  secciones: readonly SeccionNavegacion[];
  moduloActivo: IdModulo | undefined;
  onNavegar?: () => void;
  /** Pendientes por módulo: el icono lleva una insignia con el número si es mayor que cero. */
  contadores?: Partial<Record<IdModulo, number>>;
}) {
  const { marca } = useConfiguracion();
  return (
    <div className="flex h-full w-(--ancho-riel) shrink-0 flex-col items-center border-r border-borde bg-superficie py-2">
      <Link
        href="/"
        onClick={onNavegar}
        aria-label={`${marca.nombre}: ir a mi inicio`}
        className="mb-2 flex size-10 items-center justify-center rounded-md"
      >
        {marca.logo ? (
          <Image
            src={marca.logo}
            alt=""
            width={32}
            height={32}
            unoptimized
            className="size-8 rounded-md object-contain"
          />
        ) : (
          <span className="flex size-8 items-center justify-center rounded-md bg-marca text-sm font-semibold text-marca-texto">
            {marca.nombre.trim().slice(0, 1).toUpperCase()}
          </span>
        )}
      </Link>
      <nav
        aria-label="Módulos"
        className="flex w-full flex-1 flex-col items-center gap-1 overflow-y-auto"
      >
        {gruposPorArea(secciones).map((grupo, indice) => (
          <div
            key={grupo.area}
            role="group"
            aria-label={grupo.area}
            className="flex w-full shrink-0 flex-col items-center gap-1"
          >
            {indice > 0 ? <Separator className="mb-1 w-8" /> : null}
            {grupo.secciones.map(({ modulo, items }) => {
              const activo = modulo.id === moduloActivo;
              const Icono = modulo.icono;
              const pendientes = contadores?.[modulo.id] ?? 0;
              return (
                <Tooltip key={modulo.id}>
                  <TooltipTrigger
                    render={
                      <Link
                        href={items[0].ruta}
                        onClick={onNavegar}
                        aria-label={
                          pendientes > 0
                            ? `${modulo.nombre}, ${pendientes} pendientes`
                            : modulo.nombre
                        }
                        aria-current={activo ? "true" : undefined}
                        className={cn(
                          "relative flex size-10 items-center justify-center rounded-md transition-colors duration-150 ease-salida max-lg:size-11",
                          activo
                            ? "bg-marca-sutil text-marca before:absolute before:top-2 before:bottom-2 before:-left-2 before:w-0.5 before:rounded-full before:bg-marca"
                            : "text-texto-secundario hover:bg-superficie-hundida hover:text-texto",
                        )}
                      />
                    }
                  >
                    <Icono aria-hidden className="size-4" />
                    {pendientes > 0 ? (
                      <span
                        aria-hidden
                        className="absolute top-0.5 right-0.5 flex h-4 min-w-4 items-center justify-center rounded-full bg-peligro px-1 text-xs leading-none font-semibold text-superficie tabular-nums"
                      >
                        {pendientes > 99 ? "99+" : pendientes}
                      </span>
                    ) : null}
                  </TooltipTrigger>
                  <TooltipContent side="right">{modulo.nombre}</TooltipContent>
                </Tooltip>
              );
            })}
          </div>
        ))}
      </nav>
      <div className="pt-2">
        <MenuUsuario compacto lado="right" />
      </div>
    </div>
  );
}
