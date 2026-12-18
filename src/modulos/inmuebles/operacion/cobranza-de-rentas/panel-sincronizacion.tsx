"use client";

import type { ReactNode } from "react";
import Link from "next/link";
import { ArrowRight, CircleAlert, CircleCheck, RefreshCw } from "lucide-react";

import {
  InsigniaDemostracion,
  MotivoDeshabilitado,
  SectionCard,
} from "@/components/shared";
import { useEsAccesible } from "@/components/layout/use-es-accesible";
import { Button, buttonVariants } from "@/components/ui/button";
import {
  MOTIVO_SIN_CONTABILIDAD,
  MOTIVO_SIN_SUCURSAL,
  repoLotesDeSincronizacion,
  sincronizar,
} from "@/modulos/administracion";
import { repoPolizas } from "@/modulos/contabilidad";
import {
  repoMovimientosBancarios,
  type CuentaPorCobrar,
  type Pago,
} from "@/modulos/finanzas";
import { useLista, useMutacion } from "@/nucleo/datos/hooks";
import { mesDe } from "@/nucleo/fechas";
import {
  formatCantidad,
  formatMesAnio,
  formatMoneda,
  formatNumero,
  haceCuanto,
} from "@/nucleo/formato";
import { useSolucionActiva } from "@/nucleo/modulos/configuracion";
import { usePermiso, useSesion } from "@/nucleo/sesion/use-sesion";
import type { FechaISO } from "@/nucleo/tipos";

import { resumenDeSincronizacion, type ConteoConImporte } from "./agregados";

/** La pantalla de Contabilidad donde se revisa el estatus de cada operación. */
const RUTA_OPERACIONES = "/contabilidad/operaciones";

const ID_MOTIVO = "motivo-sincronizar-ahora";

function conImporte({ cuantas, importe }: ConteoConImporte): string {
  return `${formatNumero(cuantas)} · ${formatMoneda(importe)}`;
}

function Renglon({
  etiqueta,
  valor,
  enOrden,
}: {
  etiqueta: string;
  valor: ReactNode;
  enOrden: boolean;
}) {
  const Icono = enOrden ? CircleCheck : CircleAlert;
  return (
    <li className="flex items-center justify-between gap-3 py-2">
      <span className="flex min-w-0 items-center gap-2 text-sm text-texto">
        <Icono
          aria-hidden
          className={
            enOrden ? "size-4 shrink-0 text-exito" : "size-4 shrink-0 text-atencion"
          }
        />
        {etiqueta}
      </span>
      <span className="shrink-0 text-sm font-medium text-texto tabular-nums">
        {valor}
      </span>
    </li>
  );
}

/**
 * Panel de sincronización con el ERP contable (simulado, guía de Finco p5):
 * rentas facturadas del mes, cobros aplicados, pólizas generadas, diferencias
 * por conciliar y el último envío. «Sincronizar ahora» manda las pólizas del
 * mes como la pantalla de integraciones, sin descargar archivo. Solo lo ve
 * quien puede sincronizar.
 */
export function PanelSincronizacion({
  rentas,
  pagos,
  cargando,
  hoy,
}: {
  rentas: readonly CuentaPorCobrar[];
  pagos: readonly Pago[];
  cargando: boolean;
  hoy: FechaISO;
}) {
  const puedeSincronizar = usePermiso("administracion.integraciones.sincronizar");
  const conContabilidad = useSolucionActiva("contabilidad");
  const { sucursalActivaId } = useSesion();
  const esAccesible = useEsAccesible();
  const movimientos = useLista(repoMovimientosBancarios);
  const polizas = useLista(repoPolizas);
  const lotes = useLista(repoLotesDeSincronizacion);
  const mes = mesDe(hoy);

  const enviar = useMutacion({
    ejecutar: () => sincronizar({ entidad: "POLIZAS", periodo: mes, automatica: false }),
    exito: ({ lote }) =>
      `Pólizas de ${formatMesAnio(mes)} enviadas al ERP contable (simulado): ${formatCantidad(lote.enviados, "enviada", "enviadas")}${
        lote.rechazados > 0
          ? `, ${formatCantidad(lote.rechazados, "rechazada", "rechazadas")}`
          : ""
      }.`,
  });

  if (!puedeSincronizar) return null;

  const resumen = resumenDeSincronizacion({
    rentas,
    pagos,
    movimientos: movimientos.datos,
    polizas: polizas.datos,
    lotes: lotes.datos,
    hoy,
  });
  const listo =
    !cargando && !movimientos.cargando && !polizas.cargando && !lotes.cargando;
  const motivo = !conContabilidad
    ? MOTIVO_SIN_CONTABILIDAD
    : sucursalActivaId === null
      ? MOTIVO_SIN_SUCURSAL
      : undefined;
  const { ultimaSincronizacion: ultima, diferenciasPorConciliar: diferencias } = resumen;

  return (
    <SectionCard titulo="ERP contable" extra={<InsigniaDemostracion />}>
      <div className="flex flex-col gap-3">
        <p className="text-xs text-texto-secundario" aria-live="polite">
          {ultima
            ? `Última sincronización de pólizas ${haceCuanto(ultima.creadoEn)}${ultima.periodo ? `, periodo ${formatMesAnio(ultima.periodo)}` : ""}.`
            : "Las pólizas todavía no se han sincronizado."}
        </p>
        {listo ? (
          <ul aria-label="Sincronización del mes" className="divide-y divide-borde">
            <Renglon
              etiqueta="Rentas facturadas del mes"
              valor={conImporte(resumen.rentasFacturadas)}
              enOrden
            />
            <Renglon
              etiqueta="Pagos aplicados"
              valor={conImporte(resumen.pagosAplicados)}
              enOrden
            />
            <Renglon
              etiqueta="Pólizas contables generadas"
              valor={formatNumero(resumen.polizasGeneradas)}
              enOrden
            />
            <Renglon
              etiqueta="Diferencias por conciliar"
              valor={conImporte(diferencias)}
              enOrden={diferencias.cuantas === 0}
            />
          </ul>
        ) : (
          <p className="text-sm text-texto-secundario">Cargando…</p>
        )}
        <div className="flex flex-wrap items-start gap-2">
          {esAccesible(RUTA_OPERACIONES) ? (
            <Link
              href={RUTA_OPERACIONES}
              className={buttonVariants({ variant: "outline", size: "sm" })}
            >
              Revisar diferencias
              <ArrowRight aria-hidden />
            </Link>
          ) : null}
          <div className="flex flex-col gap-1">
            <Button
              size="sm"
              disabled={motivo !== undefined || enviar.pendiente}
              aria-describedby={motivo ? ID_MOTIVO : undefined}
              onClick={() => void enviar.ejecutar(undefined)}
            >
              <RefreshCw aria-hidden />
              {enviar.pendiente ? "Sincronizando…" : "Sincronizar ahora"}
            </Button>
            {motivo ? <MotivoDeshabilitado id={ID_MOTIVO} motivo={motivo} /> : null}
          </div>
        </div>
      </div>
    </SectionCard>
  );
}
