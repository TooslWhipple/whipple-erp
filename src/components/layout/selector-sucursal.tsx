"use client";

import { Building, Check, ChevronDown } from "lucide-react";

import { Button } from "@/components/ui/button";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuGroup,
  DropdownMenuItem,
  DropdownMenuLabel,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";
import { useLista } from "@/nucleo/datos/hooks";
import { repoSucursales } from "@/nucleo/sesion/repositorios";
import { useSesion } from "@/nucleo/sesion/use-sesion";

/**
 * Sucursal activa. Un rol global elige entre las sucursales activas o
 * "Todas"; un rol de sucursal solo ve la suya y no puede cambiarla.
 */
export function SelectorSucursal() {
  const { rol, sucursalActivaId, cambiarSucursal } = useSesion();
  const { datos } = useLista(repoSucursales);
  const activas = datos.filter((sucursal) => sucursal.activa);
  const actual = datos.find((sucursal) => sucursal.id === sucursalActivaId);
  const etiqueta = actual ? actual.nombre : "Todas las sucursales";

  if (rol?.alcance !== "GLOBAL") {
    return (
      <span
        className="inline-flex h-control items-center gap-2 rounded-md px-2 text-sm text-texto-secundario max-lg:hidden"
        title="Tu rol opera solo en tu sucursal"
      >
        <Building aria-hidden className="size-4" />
        <span className="max-w-44 truncate">{actual?.nombre ?? ""}</span>
      </span>
    );
  }

  return (
    <DropdownMenu>
      <DropdownMenuTrigger
        render={<Button variant="ghost" aria-label={`Sucursal: ${etiqueta}`} />}
      >
        <Building aria-hidden />
        <span className="max-w-44 truncate max-lg:hidden">{etiqueta}</span>
        <ChevronDown aria-hidden className="max-lg:hidden" />
      </DropdownMenuTrigger>
      <DropdownMenuContent align="end" className="w-60">
        <DropdownMenuGroup>
          <DropdownMenuLabel>Sucursal</DropdownMenuLabel>
          <DropdownMenuItem onClick={() => cambiarSucursal(null)}>
            Todas las sucursales
            {sucursalActivaId === null ? (
              <Check aria-hidden className="ml-auto text-marca!" />
            ) : null}
          </DropdownMenuItem>
          <DropdownMenuSeparator />
          {activas.map((sucursal) => (
            <DropdownMenuItem
              key={sucursal.id}
              onClick={() => cambiarSucursal(sucursal.id)}
            >
              <span className="flex min-w-0 flex-col">
                <span className="truncate">{sucursal.nombre}</span>
                <span className="text-xs text-texto-secundario">{sucursal.ciudad}</span>
              </span>
              {sucursalActivaId === sucursal.id ? (
                <Check aria-hidden className="ml-auto text-marca!" />
              ) : null}
            </DropdownMenuItem>
          ))}
        </DropdownMenuGroup>
      </DropdownMenuContent>
    </DropdownMenu>
  );
}
