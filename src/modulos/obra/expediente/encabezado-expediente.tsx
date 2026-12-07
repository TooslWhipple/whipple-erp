"use client";

import Link from "next/link";
import { ArrowLeft, FolderKanban } from "lucide-react";

import { KpiCard, KpiRow, PageHeader, StatusChip } from "@/components/shared";
import { buttonVariants } from "@/components/ui/button";
import {
  ETIQUETA_ESTADO_PROYECTO,
  TONO_ESTADO_PROYECTO,
  presupuestoTotal,
} from "@/modulos/proyectos";
import { formatMonedaCompacta, formatNumero, formatPorcentaje } from "@/nucleo/formato";
import { usePermiso } from "@/nucleo/sesion/use-sesion";

import { ChipSemaforo } from "../comun/piezas";
import { kpisExpediente, tonoDeIndice } from "./agregados";
import type { ContextoExpediente } from "./contexto";

/** Encabezado del expediente: identidad del proyecto y los indicadores de su obra. */
export function EncabezadoExpediente({
  proyecto,
  cliente,
  contratos,
  cortes,
  estimaciones,
  hoy,
}: ContextoExpediente) {
  const puedeVerProyecto = usePermiso("proyectos.proyectos.ver");
  const kpis = kpisExpediente(contratos, cortes, estimaciones, hoy);
  const hayObra = kpis.contratos > 0;

  return (
    <>
      <PageHeader
        titulo={proyecto.nombre}
        descripcion={
          <span className="inline-flex flex-wrap items-center gap-x-2 gap-y-1">
            <span className="font-mono">{proyecto.clave}</span>
            <span aria-hidden>·</span>
            <span>{cliente?.nombre ?? "Cliente no encontrado"}</span>
            <StatusChip
              tono={TONO_ESTADO_PROYECTO[proyecto.estado]}
              etiqueta={ETIQUETA_ESTADO_PROYECTO[proyecto.estado]}
            />
            {kpis.semaforo ? <ChipSemaforo semaforo={kpis.semaforo} /> : null}
          </span>
        }
        acciones={
          <>
            <Link href="/obra" className={buttonVariants({ variant: "outline" })}>
              <ArrowLeft aria-hidden />
              Control de obra
            </Link>
            {puedeVerProyecto ? (
              <Link
                href={`/proyectos/${proyecto.id}`}
                className={buttonVariants({ variant: "outline" })}
              >
                <FolderKanban aria-hidden />
                Ver proyecto
              </Link>
            ) : null}
          </>
        }
      />
      <KpiRow>
        <KpiCard
          etiqueta="Presupuesto de obra"
          valor={hayObra ? formatMonedaCompacta(kpis.presupuesto) : "—"}
          subtexto={
            hayObra
              ? `${formatNumero(kpis.contratos)} ${kpis.contratos === 1 ? "contrato" : "contratos"}; proyecto ${formatMonedaCompacta(presupuestoTotal(proyecto))}`
              : "sin contratos de obra"
          }
        />
        <KpiCard
          etiqueta="Avance físico"
          valor={
            kpis.avanceFisico === null ? "—" : formatPorcentaje(kpis.avanceFisico, 0)
          }
          subtexto={
            hayObra ? `planeado ${formatPorcentaje(kpis.avancePlaneado, 0)}` : undefined
          }
        />
        <KpiCard
          etiqueta="Índice de tiempo (SPI)"
          valor={kpis.spi === null ? "—" : formatNumero(kpis.spi)}
          tono={tonoDeIndice(kpis.spi)}
          subtexto="valor ganado sobre planeado"
        />
        <KpiCard
          etiqueta="Índice de costo (CPI)"
          valor={kpis.cpi === null ? "—" : formatNumero(kpis.cpi)}
          tono={tonoDeIndice(kpis.cpi)}
          subtexto="informativo: ganado sobre estimado"
        />
      </KpiRow>
    </>
  );
}
