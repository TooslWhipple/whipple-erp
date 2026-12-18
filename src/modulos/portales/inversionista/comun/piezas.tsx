"use client";

import type { ReactNode } from "react";
import { useQueryClient } from "@tanstack/react-query";
import { UserX } from "lucide-react";

import {
  EmptyState,
  EstadoError,
  InsigniaDemostracion,
  PageHeader,
} from "@/components/shared";
import { Skeleton } from "@/components/ui/skeleton";
import { RAIZ_CONSULTAS } from "@/nucleo/datos/hooks";

import type { DatosDelPortalInversionista } from "../dominio/tipos";
import type { EstadoDelPortalInversionista } from "./use-portal-inversionista";

/**
 * Marco de cada pantalla del portal de inversionistas: el encabezado con el
 * nombre del inversionista y la insignia, y el contenido solo cuando ya hay
 * datos. El encabezado va en `data-no-imprimir`: `@media print` no lo oculta
 * por su cuenta y saldría impreso sobre la hoja.
 */
export function MarcoDelPortalInversionista({
  portal,
  titulo,
  descripcion,
  children,
}: {
  portal: EstadoDelPortalInversionista;
  titulo: string;
  descripcion: string;
  children: (datos: DatosDelPortalInversionista) => ReactNode;
}) {
  const clienteConsultas = useQueryClient();
  const { datos } = portal;
  return (
    <>
      <div data-no-imprimir>
        <PageHeader
          titulo={titulo}
          descripcion={
            datos ? (
              <>
                <span className="font-medium text-texto">
                  {datos.inversionista.nombre}
                </span>
                {` · ${descripcion}`}
              </>
            ) : (
              descripcion
            )
          }
          acciones={<InsigniaDemostracion />}
        />
      </div>
      {portal.sinInversionista ? (
        <div className="rounded-lg border border-borde bg-superficie">
          <EmptyState
            icono={UserX}
            titulo="Este portal es para inversionistas: entra con un usuario inversionista"
            descripcion="Aquí cada inversionista ve sus fondos, sus movimientos de capital y sus estados de cuenta."
          />
        </div>
      ) : portal.error ? (
        <EstadoError
          error={portal.error}
          onReintentar={() =>
            void clienteConsultas.invalidateQueries({ queryKey: [RAIZ_CONSULTAS] })
          }
        />
      ) : datos ? (
        children(datos)
      ) : (
        <div className="space-y-4" aria-busy="true">
          <Skeleton className="h-24 w-full" />
          <Skeleton className="h-64 w-full" />
        </div>
      )}
    </>
  );
}
