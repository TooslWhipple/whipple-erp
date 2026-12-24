"use client";

import type { ReactNode } from "react";
import { useQueryClient } from "@tanstack/react-query";
import { UserX } from "lucide-react";

import {
  EmptyState,
  EstadoError,
  InsigniaDemostracion,
  PageHeader,
  VistaTelefono,
} from "@/components/shared";
import { Skeleton } from "@/components/ui/skeleton";
import { RAIZ_CONSULTAS } from "@/nucleo/datos/hooks";

import type { DatosDeSalud, EstadoDeLaAppDeSalud } from "../dominio/tipos";

/**
 * Marco de cada pantalla de la app de salud (decisión 2 del sub-plan 20b): el
 * encabezado con el nombre del paciente y, dentro del teléfono, la insignia de
 * demostración y el contenido cuando ya hay datos. Un usuario sin paciente
 * (ni ligado ni por supervisar) ve el aviso en vez del contenido.
 */
export function MarcoDeLaAppDeSalud({
  app,
  titulo,
  descripcion,
  children,
}: {
  app: EstadoDeLaAppDeSalud;
  titulo: string;
  descripcion: string;
  children: (datos: DatosDeSalud) => ReactNode;
}) {
  const clienteConsultas = useQueryClient();
  const { datos } = app;
  return (
    <>
      <PageHeader
        titulo={titulo}
        descripcion={
          datos ? (
            <>
              <span className="font-medium text-texto">{datos.paciente.nombre}</span>
              {` · ${descripcion}`}
            </>
          ) : (
            descripcion
          )
        }
      />
      <VistaTelefono titulo={titulo}>
        <div className="flex justify-center">
          <InsigniaDemostracion />
        </div>
        {app.sinPaciente ? (
          <EmptyState
            icono={UserX}
            titulo="Esta app es para pacientes: entra con un usuario paciente"
            descripcion="La app muestra las citas y el tratamiento de un paciente."
          />
        ) : app.error ? (
          <EstadoError
            error={app.error}
            onReintentar={() =>
              void clienteConsultas.invalidateQueries({ queryKey: [RAIZ_CONSULTAS] })
            }
          />
        ) : datos ? (
          children(datos)
        ) : (
          <div className="space-y-3" aria-busy="true">
            <Skeleton className="h-16 w-full" />
            <Skeleton className="h-28 w-full" />
            <Skeleton className="h-28 w-full" />
          </div>
        )}
      </VistaTelefono>
    </>
  );
}
