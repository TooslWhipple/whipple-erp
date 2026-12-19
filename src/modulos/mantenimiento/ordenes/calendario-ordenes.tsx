"use client";

import { ChevronLeft, ChevronRight } from "lucide-react";

import { SectionCard } from "@/components/shared";
import { FONDO_TONO } from "@/components/shared/status-chip";
import { Button } from "@/components/ui/button";
import { mesDe, sumarMeses } from "@/nucleo/fechas";
import { formatMesAnio } from "@/nucleo/formato";
import type { FechaISO } from "@/nucleo/tipos";
import { cn } from "@/lib/utils";

import { ETIQUETA_ESTADO_ORDEN, TONO_ESTADO_ORDEN } from "../dominio/ordenes";
import { calendarioDelMes, type FilaOrden } from "./agregados";

const DIAS_SEMANA = ["Lun", "Mar", "Mié", "Jue", "Vie", "Sáb", "Dom"];
/** Órdenes que caben en la celda de un día; el resto se resume. */
const VISIBLES_POR_DIA = 3;

/** Calendario mensual de órdenes por fecha programada. */
export function CalendarioOrdenes({
  filas,
  mes,
  onMes,
  hoy,
  onAbrir,
}: {
  filas: readonly FilaOrden[];
  /** `AAAA-MM`. */
  mes: string;
  onMes: (mes: string) => void;
  hoy: FechaISO;
  onAbrir: (fila: FilaOrden) => void;
}) {
  const semanas = calendarioDelMes(filas, mes);
  const mover = (meses: number) => onMes(mesDe(sumarMeses(`${mes}-01`, meses)));

  return (
    <SectionCard
      titulo={formatMesAnio(mes)}
      extra={
        <div className="flex items-center gap-1">
          <Button
            size="icon-sm"
            variant="ghost"
            aria-label="Mes anterior"
            onClick={() => mover(-1)}
          >
            <ChevronLeft />
          </Button>
          <Button size="sm" variant="ghost" onClick={() => onMes(mesDe(hoy))}>
            Hoy
          </Button>
          <Button
            size="icon-sm"
            variant="ghost"
            aria-label="Mes siguiente"
            onClick={() => mover(1)}
          >
            <ChevronRight />
          </Button>
        </div>
      }
      sinPadding
    >
      <div className="overflow-x-auto">
        <div className="grid min-w-3xl grid-cols-7 border-t border-borde">
          {DIAS_SEMANA.map((dia) => (
            <div
              key={dia}
              className="border-b border-borde px-2 py-1.5 text-xs font-medium text-texto-secundario"
            >
              {dia}
            </div>
          ))}
          {semanas.flat().map((dia) => {
            const restantes = dia.filas.length - VISIBLES_POR_DIA;
            return (
              <div
                key={dia.fecha}
                className={cn(
                  "min-h-24 border-r border-b border-borde p-1.5",
                  !dia.delMes && "bg-superficie-hundida",
                )}
              >
                <div
                  className={cn(
                    "mb-1 text-xs tabular-nums",
                    dia.fecha === hoy
                      ? "font-semibold text-marca"
                      : "text-texto-secundario",
                  )}
                >
                  {Number(dia.fecha.slice(8, 10))}
                </div>
                <ul className="space-y-1">
                  {dia.filas.slice(0, VISIBLES_POR_DIA).map((fila) => (
                    <li key={fila.orden.id}>
                      <button
                        type="button"
                        onClick={() => onAbrir(fila)}
                        title={`${fila.orden.titulo} · ${ETIQUETA_ESTADO_ORDEN[fila.estado]}`}
                        className="rounded-sm flex w-full items-center gap-1.5 px-1 py-0.5 text-left text-xs text-texto hover:bg-superficie-hundida"
                      >
                        <span
                          aria-hidden
                          className={cn(
                            "size-1.5 shrink-0 rounded-full",
                            FONDO_TONO[TONO_ESTADO_ORDEN[fila.estado]],
                          )}
                        />
                        <span className="truncate">{fila.orden.titulo}</span>
                      </button>
                    </li>
                  ))}
                </ul>
                {restantes > 0 ? (
                  <p className="px-1 text-xs text-texto-terciario">y {restantes} más</p>
                ) : null}
              </div>
            );
          })}
        </div>
      </div>
    </SectionCard>
  );
}
