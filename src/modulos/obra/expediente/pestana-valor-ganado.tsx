"use client";

import { useMemo } from "react";
import type { ColumnDef } from "@tanstack/react-table";
import { TrendingUp } from "lucide-react";

import {
  BarraProgreso,
  DataTable,
  EmptyState,
  GraficaLineas,
  KpiCard,
  KpiRow,
  MoneyAmount,
  SectionCard,
} from "@/components/shared";
import { ETIQUETA_PARTIDA } from "@/modulos/catalogos";
import {
  formatFecha,
  formatMoneda,
  formatMonedaCompacta,
  formatNumero,
  formatPorcentaje,
} from "@/nucleo/formato";

import { ChipSemaforo, Indice } from "../comun/piezas";
import {
  datosCurvaS,
  tonoDeIndice,
  viewModelValorGanado,
  type FilaValorGanado,
} from "./agregados";
import type { ContextoExpediente } from "./contexto";

const SERIES = [
  { clave: "pv", etiqueta: "Valor planeado (PV)", tono: "serie6" },
  { clave: "ev", etiqueta: "Valor ganado (EV)", tono: "serie1" },
  { clave: "ac", etiqueta: "Costo real (AC)", tono: "serie3" },
] as const;

/** Valor ganado: índices, curva S y una tabla por contrato. */
export function PestanaValorGanado({
  contratos,
  cortes,
  estimaciones,
  hoy,
}: ContextoExpediente) {
  const vm = useMemo(
    () => viewModelValorGanado(contratos, cortes, estimaciones, hoy),
    [contratos, cortes, estimaciones, hoy],
  );

  if (!vm) {
    return (
      <div className="rounded-lg border border-borde bg-superficie">
        <EmptyState
          icono={TrendingUp}
          titulo="Sin valor ganado que medir"
          descripcion="El valor ganado se calcula con los contratos de obra y sus cortes validados."
        />
      </div>
    );
  }
  const { indicadores: i } = vm;

  const columnas: ColumnDef<FilaValorGanado>[] = [
    {
      id: "contrato",
      header: "Contrato",
      accessorFn: (f) => `${f.contrato.folio} ${ETIQUETA_PARTIDA[f.contrato.partida]}`,
      cell: ({ row }) => (
        <span className="flex min-w-0 flex-col">
          <span className="font-mono text-xs">{row.original.contrato.folio}</span>
          <span className="truncate text-xs text-texto-secundario">
            {ETIQUETA_PARTIDA[row.original.contrato.partida]}
          </span>
        </span>
      ),
    },
    {
      id: "avance",
      header: "Avance físico",
      accessorFn: (f) => f.avanceFisico,
      cell: ({ row }) => (
        <BarraProgreso
          valor={row.original.avanceFisico}
          etiqueta={`Avance físico de ${row.original.contrato.folio}`}
        />
      ),
      meta: { valorCsv: (f) => formatPorcentaje(f.avanceFisico) },
    },
    {
      id: "pv",
      header: "PV",
      accessorFn: (f) => f.pv,
      cell: ({ getValue }) => <MoneyAmount valor={getValue<number>()} />,
      meta: { alinear: "derecha", etiquetaCsv: "Valor planeado" },
    },
    {
      id: "ev",
      header: "EV",
      accessorFn: (f) => f.ev,
      cell: ({ getValue }) => <MoneyAmount valor={getValue<number>()} />,
      meta: { alinear: "derecha", etiquetaCsv: "Valor ganado" },
    },
    {
      id: "ac",
      header: "AC",
      accessorFn: (f) => f.ac,
      cell: ({ getValue }) => <MoneyAmount valor={getValue<number>()} />,
      meta: { alinear: "derecha", etiquetaCsv: "Costo real" },
    },
    {
      id: "spi",
      header: "SPI",
      accessorFn: (f) => f.spi ?? -1,
      cell: ({ row }) => (
        <span className="inline-flex items-center gap-2">
          <Indice valor={row.original.spi} />
          {row.original.semaforoSpi ? (
            <ChipSemaforo semaforo={row.original.semaforoSpi} />
          ) : null}
        </span>
      ),
      meta: { valorCsv: (f) => (f.spi === null ? "" : formatNumero(f.spi)) },
    },
    {
      id: "cpi",
      header: "CPI",
      accessorFn: (f) => f.cpi ?? -1,
      cell: ({ row }) => <Indice valor={row.original.cpi} />,
      meta: {
        alinear: "derecha",
        valorCsv: (f) => (f.cpi === null ? "" : formatNumero(f.cpi)),
      },
    },
  ];

  return (
    <div className="flex flex-col gap-6">
      <KpiRow>
        <KpiCard
          etiqueta="Índice de tiempo (SPI)"
          valor={i.spi === null ? "—" : formatNumero(i.spi)}
          tono={tonoDeIndice(i.spi)}
          subtexto="EV sobre PV"
        />
        <KpiCard
          etiqueta="Índice de costo (CPI)"
          valor={i.cpi === null ? "—" : formatNumero(i.cpi)}
          subtexto="informativo: EV sobre lo estimado"
        />
        <KpiCard
          etiqueta="Estimado al término (EAC)"
          valor={i.eac === null ? "—" : formatMonedaCompacta(i.eac)}
          subtexto={`presupuesto ${formatMonedaCompacta(i.presupuesto)}`}
        />
        <KpiCard
          etiqueta="Término proyectado"
          valor={i.fechaProyectada ? formatFecha(i.fechaProyectada) : "—"}
          subtexto={`planeado ${formatFecha(i.finPlan)}`}
        />
        <KpiCard
          etiqueta="Días de retraso"
          valor={i.diasRetraso === null ? "—" : formatNumero(Math.max(0, i.diasRetraso))}
          tono={i.diasRetraso !== null && i.diasRetraso > 0 ? "peligro" : "neutro"}
          subtexto={
            i.diasRetraso !== null && i.diasRetraso < 0
              ? `${formatNumero(-i.diasRetraso)} días antes de lo planeado`
              : "al ritmo actual"
          }
        />
      </KpiRow>

      <SectionCard
        titulo="Curva S"
        extra={
          <span className="hidden text-xs text-texto-secundario tabular-nums sm:inline">
            PV {formatMonedaCompacta(i.pv)} · EV {formatMonedaCompacta(i.ev)} · AC{" "}
            {formatMonedaCompacta(i.ac)}
          </span>
        }
      >
        <GraficaLineas
          datos={datosCurvaS(vm.curva)}
          claveX="fecha"
          series={SERIES}
          formatoValor={formatMonedaCompacta}
          etiqueta={`Curva S: a hoy el valor planeado es ${formatMoneda(i.pv)}, el valor ganado ${formatMoneda(i.ev)} y el costo real ${formatMoneda(i.ac)}.`}
        />
        <p className="mt-3 text-xs text-texto-terciario">
          El costo real es el importe bruto de las estimaciones autorizadas; como solo se
          estima lo validado, el CPI es informativo.
        </p>
      </SectionCard>

      <DataTable
        columnas={columnas}
        datos={vm.filas}
        idDeFila={(f) => f.contrato.id}
        exportar={{ nombreArchivo: "valor-ganado" }}
        ocultarEnMovil={["pv", "ac", "cpi"]}
      />
    </div>
  );
}
