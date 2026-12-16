"use client";

import type { ReactNode } from "react";
import { useQueryClient } from "@tanstack/react-query";
import { UserX } from "lucide-react";

import { EmptyState, EstadoError, PageHeader } from "@/components/shared";
import { Badge } from "@/components/ui/badge";
import { Skeleton } from "@/components/ui/skeleton";
import { cn } from "@/lib/utils";
import { ETAPAS_DE_PEDIDO, ETIQUETA_ETAPA_PEDIDO } from "@/modulos/compras";
import { RAIZ_CONSULTAS } from "@/nucleo/datos/hooks";
import { formatFecha } from "@/nucleo/formato";

import { ETIQUETA_TIPO_DE_ENTREGA } from "../dominio/pedidos";
import type { DatosDelPortal, EtapaDeFila, FilaDePedido } from "../dominio/tipos";
import type { EstadoDelPortal } from "./use-portal";

/** La insignia de C1.8: el acceso y los avisos del portal son simulados. */
export function InsigniaDemostracion() {
  return <Badge variant="outline">Conexión de demostración</Badge>;
}

/**
 * Marco de cada pantalla del portal: el encabezado con el nombre del
 * proveedor y la insignia, y el contenido solo cuando ya hay datos. Un usuario
 * sin proveedor ligado (un rol de sistema) ve el aviso en vez del contenido.
 */
export function MarcoDelPortal({
  portal,
  titulo,
  descripcion,
  conteo,
  children,
}: {
  portal: EstadoDelPortal;
  titulo: string;
  descripcion: string;
  conteo?: (datos: DatosDelPortal) => number;
  children: (datos: DatosDelPortal) => ReactNode;
}) {
  const clienteConsultas = useQueryClient();
  const { datos } = portal;
  return (
    <>
      <PageHeader
        titulo={titulo}
        conteo={datos && conteo ? conteo(datos) : undefined}
        descripcion={
          datos ? (
            <>
              <span className="font-medium text-texto">{datos.proveedor.nombre}</span>
              {` · ${descripcion}`}
            </>
          ) : (
            descripcion
          )
        }
        acciones={<InsigniaDemostracion />}
      />
      {portal.sinProveedor ? (
        <div className="rounded-lg border border-borde bg-superficie">
          <EmptyState
            icono={UserX}
            titulo="Tu usuario no tiene un proveedor ligado"
            descripcion="El portal muestra los pedidos, facturas y cargos de un proveedor. Entra con el usuario de un proveedor para verlo."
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

/** Barra de seis etapas del 10b con la actual resaltada y las anteriores rellenas. */
export function BarraDeEtapas({ seguimiento }: { seguimiento: EtapaDeFila }) {
  const actual = ETAPAS_DE_PEDIDO.indexOf(seguimiento.etapa);
  return (
    <div className="flex min-w-36 flex-col gap-1">
      <div
        role="img"
        aria-label={`Etapa: ${seguimiento.etiqueta}`}
        className="grid grid-cols-6 gap-0.5"
      >
        {ETAPAS_DE_PEDIDO.map((etapa, i) => (
          <span
            key={etapa}
            title={ETIQUETA_ETAPA_PEDIDO[etapa]}
            className={cn(
              "h-1.5 rounded-full",
              i < actual && "bg-informacion/50",
              i === actual && (etapa === "ENTREGADO" ? "bg-exito" : "bg-informacion"),
              i > actual && "bg-superficie-hundida",
            )}
          />
        ))}
      </div>
      <span className="text-xs text-texto-secundario">{seguimiento.etiqueta}</span>
    </div>
  );
}

/** La fecha de entrega del pedido con su rótulo y, si lo hay, su retraso. */
export function EntregaDelPedido({ pedido }: { pedido: FilaDePedido }) {
  const { entrega, seguimiento } = pedido;
  return (
    <span className="flex flex-col">
      <span className="whitespace-nowrap tabular-nums">
        {entrega.fecha ? formatFecha(entrega.fecha) : ETIQUETA_TIPO_DE_ENTREGA.SIN_FECHA}
      </span>
      {entrega.fecha ? (
        <span className="text-xs text-texto-secundario">
          {ETIQUETA_TIPO_DE_ENTREGA[entrega.tipo]}
        </span>
      ) : null}
      {seguimiento && seguimiento.retraso > 0 ? (
        <span className="text-xs font-medium text-peligro tabular-nums">
          {seguimiento.retraso} {seguimiento.retraso === 1 ? "día" : "días"} de retraso
        </span>
      ) : null}
    </span>
  );
}

/** Renglón etiqueta–valor de un detalle. */
export function Dato({ etiqueta, children }: { etiqueta: string; children: ReactNode }) {
  return (
    <div className="grid grid-cols-[132px_minmax(0,1fr)] gap-3 py-1.5 text-sm">
      <dt className="text-texto-secundario">{etiqueta}</dt>
      <dd className="min-w-0 break-words text-texto">{children}</dd>
    </div>
  );
}
