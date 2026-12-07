"use client";

import { LoaderCircle, RefreshCw } from "lucide-react";

import { SoloConPermiso } from "@/components/shared";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Skeleton } from "@/components/ui/skeleton";
import { useMutacion } from "@/nucleo/datos/hooks";
import { haceCuanto } from "@/nucleo/formato";
import type { MomentoISO } from "@/nucleo/tipos";

import { sincronizarBuzon } from "../datos/servicios-buzon";

/** Lo que tarda la conexión simulada, para que se vea el progreso como en una real. */
const LATENCIA_SIMULADA_MS = 900;

function esperar(ms: number): Promise<void> {
  return new Promise((resolver) => setTimeout(resolver, ms));
}

/**
 * Tarjeta de conexión con el SAT (simulada): RFC de la empresa, última
 * sincronización y el botón Sincronizar con su estado de progreso.
 */
export function TarjetaConexion({
  rfc,
  ultima,
  cargando,
}: {
  rfc: string | undefined;
  ultima: MomentoISO | undefined;
  cargando: boolean;
}) {
  const sincronizar = useMutacion({
    ejecutar: async () => {
      await esperar(LATENCIA_SIMULADA_MS);
      return sincronizarBuzon();
    },
    exito: (nuevas) =>
      `Llegaron ${nuevas.length} ${nuevas.length === 1 ? "factura nueva" : "facturas nuevas"}.`,
  });

  return (
    <div className="flex flex-wrap items-center justify-between gap-4 rounded-lg border border-borde bg-superficie px-4 py-3">
      <dl className="flex flex-wrap items-center gap-x-8 gap-y-2 text-sm">
        <div className="flex flex-col gap-0.5">
          <dt className="text-xs text-texto-secundario">Conexión</dt>
          <dd>
            <Badge variant="outline">Conexión de demostración</Badge>
          </dd>
        </div>
        <div className="flex flex-col gap-0.5">
          <dt className="text-xs text-texto-secundario">RFC de la empresa</dt>
          <dd className="font-mono">
            {cargando ? <Skeleton className="h-4 w-28" /> : (rfc ?? "—")}
          </dd>
        </div>
        <div className="flex flex-col gap-0.5">
          <dt className="text-xs text-texto-secundario">Última sincronización</dt>
          <dd>
            {cargando ? (
              <Skeleton className="h-4 w-24" />
            ) : ultima ? (
              <time dateTime={ultima}>{haceCuanto(ultima)}</time>
            ) : (
              "Nunca"
            )}
          </dd>
        </div>
      </dl>
      <SoloConPermiso permiso="finanzas.buzon-sat.sincronizar">
        <Button
          onClick={() => void sincronizar.ejecutar(undefined)}
          disabled={sincronizar.pendiente}
          aria-live="polite"
        >
          {sincronizar.pendiente ? (
            <LoaderCircle
              aria-hidden
              className="animate-spin motion-reduce:animate-none"
            />
          ) : (
            <RefreshCw aria-hidden />
          )}
          {sincronizar.pendiente ? "Sincronizando…" : "Sincronizar"}
        </Button>
      </SoloConPermiso>
    </div>
  );
}
