"use client";

import Image from "next/image";
import Link from "next/link";

import { Tooltip, TooltipContent, TooltipTrigger } from "@/components/ui/tooltip";
import { useConfiguracion } from "@/nucleo/modulos/configuracion";
import type { IdModulo } from "@/nucleo/modulos/tipos";
import { cn } from "@/lib/utils";

import { MenuUsuario } from "./menu-usuario";
import type { SeccionNavegacion } from "./navegacion";

/**
 * Riel de módulos (56 px): la marca arriba, un icono por módulo visible y el
 * avatar abajo. El módulo activo lleva una barra del color de marca y fondo sutil.
 */
export function RielModulos({
  secciones,
  moduloActivo,
  onNavegar,
}: {
  secciones: readonly SeccionNavegacion[];
  moduloActivo: IdModulo | undefined;
  onNavegar?: () => void;
}) {
  const { marca } = useConfiguracion();
  return (
    <div className="flex h-full w-14 shrink-0 flex-col items-center border-r border-borde bg-superficie py-2">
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
        {secciones.map(({ modulo, items }) => {
          const activo = modulo.id === moduloActivo;
          const Icono = modulo.icono;
          return (
            <Tooltip key={modulo.id}>
              <TooltipTrigger
                render={
                  <Link
                    href={items[0].ruta}
                    onClick={onNavegar}
                    aria-label={modulo.nombre}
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
              </TooltipTrigger>
              <TooltipContent side="right">{modulo.nombre}</TooltipContent>
            </Tooltip>
          );
        })}
      </nav>
      <div className="pt-2">
        <MenuUsuario compacto lado="right" />
      </div>
    </div>
  );
}
