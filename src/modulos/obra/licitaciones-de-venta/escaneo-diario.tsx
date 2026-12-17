"use client";

import { ScanSearch } from "lucide-react";

import { SectionCard, SoloConPermiso } from "@/components/shared";
import { Button } from "@/components/ui/button";
import { Skeleton } from "@/components/ui/skeleton";
import { useMutacion } from "@/nucleo/datos/hooks";
import { formatCantidad } from "@/nucleo/formato";
import type { FechaISO } from "@/nucleo/tipos";

import { escanearLicitaciones } from "../datos/servicios-licitaciones-de-venta";
import { PORTALES_SIMULADOS, textoDeEscaneo } from "../dominio/escaneo";
import type { EscaneoDeLicitaciones } from "../dominio/licitaciones-de-venta";
import { fraseDelEscaneo } from "./agregados";

/**
 * «Escaneo diario de licitaciones» de la captura: la frase del escaneo de
 * hoy, los ocho portales con lo que trajo cada uno y «Escanear ahora». La
 * tarea lo hace sola al abrir la aplicación; el botón usa el mismo servicio,
 * así que un segundo escaneo del día no crea nada y lo dice.
 */
export function EscaneoDiario({
  escaneoDeHoy,
  cargando,
  hoy,
}: {
  escaneoDeHoy: EscaneoDeLicitaciones | undefined;
  /** Mientras carga no se sabe si ya hubo escaneo hoy: no se dice nada. */
  cargando: boolean;
  hoy: FechaISO;
}) {
  const escanear = useMutacion({
    ejecutar: escanearLicitaciones,
    exito: (resultado) => textoDeEscaneo(resultado.escaneo.nuevas, resultado.yaEscaneado),
  });
  const nuevasDe = new Map(escaneoDeHoy?.porPortal.map((p) => [p.portalId, p.nuevas]));

  return (
    <SectionCard
      titulo="Escaneo diario de licitaciones"
      extra={
        <SoloConPermiso permiso="obra.licitaciones-de-venta.escanear">
          <Button
            size="sm"
            variant="outline"
            disabled={escanear.pendiente}
            onClick={() => void escanear.ejecutar(hoy)}
          >
            <ScanSearch aria-hidden />
            Escanear ahora
          </Button>
        </SoloConPermiso>
      }
    >
      <div className="flex flex-col gap-3">
        {cargando ? (
          <Skeleton className="h-5 w-72 max-w-full" />
        ) : (
          <p className="text-sm">{fraseDelEscaneo(escaneoDeHoy)}</p>
        )}
        <ul
          className="grid grid-cols-1 gap-2 sm:grid-cols-2 xl:grid-cols-4"
          aria-label="Portales revisados"
        >
          {PORTALES_SIMULADOS.map((portal) => {
            const nuevas = nuevasDe.get(portal.id) ?? 0;
            return (
              <li
                key={portal.id}
                className="flex min-w-0 items-center justify-between gap-2 rounded-md border border-borde px-3 py-2 text-sm"
              >
                <span className="min-w-0 break-words">{portal.nombre}</span>
                {cargando ? null : (
                  <span className="shrink-0 text-texto-secundario tabular-nums">
                    {formatCantidad(nuevas, "nueva", "nuevas")}
                  </span>
                )}
              </li>
            );
          })}
        </ul>
      </div>
    </SectionCard>
  );
}
