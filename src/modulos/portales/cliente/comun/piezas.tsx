"use client";

import type { ReactNode } from "react";
import { useQueryClient } from "@tanstack/react-query";
import { PowerOff, UserX } from "lucide-react";

import {
  EmptyState,
  EstadoError,
  InsigniaDemostracion,
  PageHeader,
  VistaTelefono,
} from "@/components/shared";
import { Skeleton } from "@/components/ui/skeleton";
import { cn } from "@/lib/utils";
import { RAIZ_CONSULTAS } from "@/nucleo/datos/hooks";
import { solucionDe, type IdSolucion } from "@/nucleo/modulos/soluciones";

import type { DatosDelPortalCliente, EstadoDelPortalCliente } from "../dominio/tipos";

/**
 * Marco de cada pantalla del portal del cliente (decisiones 10 y 11): el
 * encabezado con el nombre del cliente y, dentro del teléfono, la insignia de
 * demostración y el contenido cuando ya hay datos. Un usuario sin cliente
 * (ni ligado ni por supervisar) ve el aviso en vez del contenido.
 */
export function MarcoDelPortalCliente({
  portal,
  titulo,
  descripcion,
  children,
}: {
  portal: EstadoDelPortalCliente;
  titulo: string;
  descripcion: string;
  children: (datos: DatosDelPortalCliente) => ReactNode;
}) {
  const clienteConsultas = useQueryClient();
  const { datos } = portal;
  return (
    <>
      <PageHeader
        titulo={titulo}
        descripcion={
          datos ? (
            <>
              <span className="font-medium text-texto">{datos.cliente.nombre}</span>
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
        {portal.sinCliente ? (
          <EmptyState
            icono={UserX}
            titulo="Tu usuario no tiene un cliente ligado"
            descripcion="El portal muestra los locales, oficinas, rentas y casos de un cliente. Entra con el usuario de un cliente para verlo."
          />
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

/** El aviso de una sección que no tiene contenido porque su solución está apagada. */
export function SolucionApagada({
  soluciones,
  que,
}: {
  soluciones: readonly IdSolucion[];
  que: string;
}) {
  const nombres = soluciones.map((id) => `«${solucionDe(id).nombre}»`).join(" ni ");
  return (
    <EmptyState
      icono={PowerOff}
      titulo={`${que} no está disponible`}
      descripcion={`La empresa no tiene prendida ${nombres}.`}
    />
  );
}

/** Tarjeta de una fila del portal en el teléfono. */
export function TarjetaDelPortal({
  children,
  className,
}: {
  children: ReactNode;
  className?: string;
}) {
  return (
    <div
      className={cn(
        "space-y-1.5 rounded-lg border border-borde bg-superficie p-3",
        className,
      )}
    >
      {children}
    </div>
  );
}

/** Título de una sección dentro del teléfono. */
export function TituloDeSeccion({ children }: { children: ReactNode }) {
  return <h4 className="text-xs font-medium text-texto-secundario">{children}</h4>;
}
