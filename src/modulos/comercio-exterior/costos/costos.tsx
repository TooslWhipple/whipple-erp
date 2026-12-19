"use client";

import { useState } from "react";
import { useQueryClient } from "@tanstack/react-query";
import type { ColumnDef } from "@tanstack/react-table";
import { Calculator } from "lucide-react";

import {
  DataTable,
  EmptyState,
  EstadoError,
  KpiCard,
  KpiRow,
  MoneyAmount,
  PageHeader,
  SectionCard,
  StatusChip,
} from "@/components/shared";
import { RAIZ_CONSULTAS, useLista } from "@/nucleo/datos/hooks";
import { formatMoneda, formatNumero, formatPorcentaje } from "@/nucleo/formato";

import { repoCostos, repoEmbarques } from "../datos/repositorios";
import {
  ETIQUETA_SEMAFORO,
  TOLERANCIA_DE_SOBRECOSTO,
  TONO_SEMAFORO,
  resumenDeCostos,
  totalesDeCostos,
  type ResumenDeCostos,
} from "../dominio/costos";
import { PanelCostos } from "./panel-costos";

/**
 * Costos logísticos (sub-plan 15, diseño propio por validar con Allan): lo
 * que costó traer cada embarque contra lo presupuestado, en pesos.
 */
export function PantallaCostos() {
  const clienteConsultas = useQueryClient();
  const lineas = useLista(repoCostos);
  const embarques = useLista(repoEmbarques);
  const [seleccionId, setSeleccionId] = useState<string | undefined>(undefined);

  const cargando = lineas.cargando || embarques.cargando;
  const error = lineas.error ?? embarques.error;
  const resumenes = cargando
    ? []
    : resumenDeCostos(embarques.datos, lineas.datos).sort((a, b) =>
        b.embarque.referencia.localeCompare(a.embarque.referencia),
      );
  const totales = totalesDeCostos(embarques.datos, lineas.datos);
  const seleccionado = resumenes.find((r) => r.embarque.id === seleccionId);
  const tolerancia = formatPorcentaje(TOLERANCIA_DE_SOBRECOSTO, 0);

  const columnas: ColumnDef<ResumenDeCostos>[] = [
    {
      id: "embarque",
      header: "Embarque",
      accessorFn: (r) => r.embarque.referencia,
      cell: ({ row }) => (
        <span className="flex min-w-0 flex-col">
          <span className="font-medium text-texto tabular-nums">
            {row.original.embarque.referencia}
          </span>
          <span className="truncate text-xs text-texto-secundario">
            {row.original.embarque.mercancia}
          </span>
        </span>
      ),
    },
    {
      id: "desviacion",
      header: "Desviación",
      accessorFn: (r) => r.desviacion.fraccion ?? "",
      cell: ({ row }) => {
        const { semaforo, fraccion } = row.original.desviacion;
        if (!semaforo) {
          return <span className="text-texto-secundario">Sin costo real</span>;
        }
        return (
          <span className="flex flex-wrap items-center gap-2">
            <StatusChip
              tono={TONO_SEMAFORO[semaforo]}
              etiqueta={ETIQUETA_SEMAFORO[semaforo]}
            />
            {fraccion !== undefined ? (
              <span className="text-xs tabular-nums">{formatPorcentaje(fraccion)}</span>
            ) : null}
          </span>
        );
      },
    },
    {
      id: "presupuesto",
      header: "Presupuesto",
      accessorFn: (r) => r.presupuestoTotalMxn,
      cell: ({ row }) => <MoneyAmount valor={row.original.presupuestoTotalMxn} />,
    },
    {
      id: "real",
      header: "Costo real",
      accessorFn: (r) => r.realParcialMxn,
      cell: ({ row }) => <MoneyAmount valor={row.original.realParcialMxn} />,
    },
    {
      id: "diferencia",
      header: "Diferencia",
      accessorFn: (r) => r.desviacion.diferenciaMxn,
      cell: ({ row }) =>
        row.original.desviacion.semaforo ? (
          <MoneyAmount valor={row.original.desviacion.diferenciaMxn} conSigno />
        ) : (
          <span className="text-texto-secundario">—</span>
        ),
    },
    {
      id: "sinReal",
      header: "Sin costo real",
      accessorFn: (r) => r.conceptosSinReal,
      cell: ({ row }) => (
        <span className="tabular-nums">
          {row.original.lineas.length === 0
            ? "Sin presupuesto"
            : formatNumero(row.original.conceptosSinReal)}
        </span>
      ),
    },
  ];

  const sinEmbarques = !cargando && embarques.datos.length === 0;

  return (
    <>
      <PageHeader
        titulo="Costos logísticos"
        conteo={cargando ? undefined : embarques.datos.length}
        descripcion={`Costo real contra presupuesto por embarque, en pesos. Más de ${tolerancia} por encima es sobrecosto.`}
      />
      {error ? (
        <EstadoError
          error={error}
          onReintentar={() =>
            void clienteConsultas.invalidateQueries({ queryKey: [RAIZ_CONSULTAS] })
          }
        />
      ) : sinEmbarques ? (
        <EmptyState
          icono={Calculator}
          titulo="Sin embarques"
          descripcion="Los costos se capturan por embarque: registra uno en Embarques."
        />
      ) : (
        <div className="flex flex-col gap-4">
          <KpiRow>
            <KpiCard
              etiqueta="Presupuesto"
              valor={formatMoneda(totales.presupuestoMxn)}
              cargando={cargando}
            />
            <KpiCard
              etiqueta="Costo real capturado"
              valor={formatMoneda(totales.realMxn)}
              cargando={cargando}
            />
            <KpiCard
              etiqueta="Diferencia de lo facturado"
              valor={<MoneyAmount valor={totales.diferenciaMxn} conSigno />}
              subtexto={
                totales.fraccion !== undefined
                  ? `${formatPorcentaje(totales.fraccion)} contra su presupuesto`
                  : "Sin costo real todavía"
              }
              cargando={cargando}
            />
            <KpiCard
              etiqueta="Embarques con sobrecosto"
              valor={formatNumero(totales.embarquesEnRojo)}
              tono={totales.embarquesEnRojo > 0 ? "peligro" : "neutro"}
              subtexto={`Más de ${tolerancia} por encima`}
              cargando={cargando}
            />
          </KpiRow>
          <SectionCard sinPadding>
            <DataTable
              columnas={columnas}
              datos={resumenes}
              cargando={cargando}
              tamanoPagina={10}
              exportar={{ nombreArchivo: "costos-logisticos" }}
              idDeFila={(r) => r.embarque.id}
              filaActivaId={seleccionId}
              onFilaClick={(r) => setSeleccionId(r.embarque.id)}
              ocultarEnMovil={["diferencia", "sinReal"]}
            />
          </SectionCard>
        </div>
      )}
      <PanelCostos resumen={seleccionado} onCerrar={() => setSeleccionId(undefined)} />
    </>
  );
}
