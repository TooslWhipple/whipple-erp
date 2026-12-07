"use client";

import { CalendarRange, Gavel } from "lucide-react";

import { EmptyState, SectionCard } from "@/components/shared";
import { Button } from "@/components/ui/button";
import { usePermiso } from "@/nucleo/sesion/use-sesion";

import type { ContextoExpediente } from "./contexto";
import { CronogramaGantt, LeyendaGantt } from "./cronograma-gantt";
import { viewModelGantt } from "./gantt";

/** Cronograma: Gantt por fase con lo planeado, lo real y la línea de hoy. */
export function PestanaCronograma({ cronograma, hoy, abrirPestana }: ContextoExpediente) {
  const puedeLicitar = usePermiso("obra.licitaciones.gestionar");
  const vm = viewModelGantt(cronograma, hoy);

  if (!vm) {
    return (
      <div className="rounded-lg border border-borde bg-superficie">
        <EmptyState
          icono={CalendarRange}
          titulo="Este proyecto aún no tiene cronograma"
          descripcion="Cada contrato adjudicado agrega su actividad de construcción al cronograma."
          accion={
            puedeLicitar ? (
              <Button variant="outline" onClick={() => abrirPestana("licitaciones")}>
                <Gavel aria-hidden />
                Ir a licitaciones
              </Button>
            ) : undefined
          }
        />
      </div>
    );
  }

  return (
    <SectionCard titulo="Cronograma por fases" extra={<LeyendaGantt />} sinPadding>
      <CronogramaGantt vm={vm} />
    </SectionCard>
  );
}
