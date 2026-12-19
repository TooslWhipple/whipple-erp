"use client";

import type { ColumnDef } from "@tanstack/react-table";
import { GraduationCap } from "lucide-react";

import {
  DataTable,
  EmptyState,
  GraficaBarras,
  KpiCard,
  KpiRow,
  SectionCard,
  StatusChip,
  type SerieGrafica,
} from "@/components/shared";
import {
  formatCantidad,
  formatMesAnio,
  formatNumero,
  formatPorcentaje,
} from "@/nucleo/formato";

import {
  ETIQUETA_CAUSA,
  MESES_DE_CUMPLIMIENTO,
  TONO_KPI_NIVEL_DE_CUMPLIMIENTO,
  TONO_NIVEL_DE_CUMPLIMIENTO,
  UMBRAL_DE_CUMPLIMIENTO,
  causaPrincipal,
  cumplimientoPorDepartamento,
  cumplimientoPorMes,
  cumplimientoPorZona,
  nivelDeCumplimiento,
  resumenDeCumplimiento,
  tendencia,
  type CumplimientoDeGrupo,
} from "../dominio/cumplimiento";
import type { DatosDeCapacitacion } from "./use-capacitacion";

const SERIE_CUMPLIMIENTO: readonly SerieGrafica[] = [
  { clave: "cumplimiento", etiqueta: "Cumplimiento", tono: "serie1" },
];

/** Texto del umbral, escrito con la constante del dominio. */
const NOTA_UMBRAL = `Rojo por debajo de ${formatPorcentaje(UMBRAL_DE_CUMPLIMIENTO, 0)}`;

function porcentajeOGuion(porcentaje: number | null): string {
  return porcentaje === null ? "—" : formatPorcentaje(porcentaje);
}

/** Diferencia en puntos porcentuales con un decimal: «−4.0 pts». */
function enPuntos(diferencia: number): string {
  const signo = diferencia < 0 ? "−" : "+";
  return `${signo}${(Math.abs(diferencia) * 100).toFixed(1)} pts`;
}

/** Un punto de la gráfica: sin resultados el mes o la zona no lleva barra. */
function punto(
  etiqueta: string,
  porcentaje: number | null,
): Record<string, string | number> {
  return porcentaje === null ? { etiqueta } : { etiqueta, cumplimiento: porcentaje };
}

function ChipDeCumplimiento({ porcentaje }: { porcentaje: number | null }) {
  return (
    <StatusChip
      tono={TONO_NIVEL_DE_CUMPLIMIENTO[nivelDeCumplimiento(porcentaje)]}
      etiqueta={porcentaje === null ? "Sin resultados" : formatPorcentaje(porcentaje)}
    />
  );
}

const COLUMNAS_DEPARTAMENTO: ColumnDef<CumplimientoDeGrupo>[] = [
  { id: "departamento", header: "Departamento", accessorFn: (f) => f.nombre },
  {
    id: "cumplimiento",
    header: "Cumplimiento",
    accessorFn: (f) => f.porcentaje ?? undefined,
    cell: ({ row }) => <ChipDeCumplimiento porcentaje={row.original.porcentaje} />,
    meta: {
      valorCsv: (f) =>
        f.porcentaje === null ? "" : Math.round(f.porcentaje * 1000) / 10,
    },
  },
  {
    id: "cumplidas",
    header: "Cumplidas",
    accessorFn: (f) => f.cumplidas,
    cell: ({ row }) => formatNumero(row.original.cumplidas),
    meta: { alinear: "derecha" },
  },
  {
    id: "no-cumplidas",
    header: "No cumplidas",
    accessorFn: (f) => f.noCumplidas,
    cell: ({ row }) => formatNumero(row.original.noCumplidas),
    meta: { alinear: "derecha" },
  },
  {
    id: "participaciones",
    header: "Participaciones",
    accessorFn: (f) => f.total,
    cell: ({ row }) => formatNumero(row.original.total),
    meta: { alinear: "derecha" },
  },
];

/**
 * Vista «Cumplimiento» (captura `p06-2`, paso 9 del sub-plan 16b): los
 * indicadores del periodo, el cumplimiento por mes y por zona, y la tabla por
 * departamento del que menos cumple al que más.
 */
export function VistaCumplimiento({ datos }: { datos: DatosDeCapacitacion }) {
  const { delPeriodo, futuras, empleados, hoy, listo } = datos;

  if (listo && delPeriodo.length === 0) {
    return (
      <EmptyState
        icono={GraduationCap}
        titulo="Sin participaciones en el periodo"
        descripcion={`Programa cursos en «Participaciones»: aquí se mide lo resuelto de los últimos ${formatCantidad(MESES_DE_CUMPLIMIENTO, "mes", "meses")}.`}
      />
    );
  }

  const resumen = resumenDeCumplimiento(delPeriodo, hoy);
  const causa = causaPrincipal(delPeriodo);
  const ultimo = tendencia(delPeriodo, hoy);
  const nivel = nivelDeCumplimiento(resumen.porcentaje);
  const porMes = cumplimientoPorMes(delPeriodo, hoy).map((m) =>
    punto(formatMesAnio(m.mes), m.porcentaje),
  );
  const porZona = cumplimientoPorZona(delPeriodo, empleados).map((z) =>
    punto(z.nombre, z.porcentaje),
  );
  const porDepartamento = cumplimientoPorDepartamento(delPeriodo, empleados);
  const formatoEje = (n: number) => formatPorcentaje(n, 0);

  return (
    <div className="flex flex-col gap-4">
      <KpiRow>
        <KpiCard
          etiqueta="Participaciones del periodo"
          valor={formatNumero(resumen.total)}
          subtexto={`${formatCantidad(resumen.porRegistrar, "por registrar", "por registrar")} · ${formatCantidad(futuras.length, "programada a futuro", "programadas a futuro")}`}
          cargando={!listo}
        />
        <KpiCard
          etiqueta="Cumplidas (SÍ)"
          valor={formatNumero(resumen.cumplidas)}
          subtexto={`${porcentajeOGuion(resumen.porcentaje)} de lo resuelto`}
          tono={TONO_KPI_NIVEL_DE_CUMPLIMIENTO[nivel]}
          cargando={!listo}
        />
        <KpiCard
          etiqueta="No cumplidas (NO)"
          valor={formatNumero(resumen.noCumplidas)}
          subtexto={
            causa ? `Causa principal: ${ETIQUETA_CAUSA[causa]}` : "Sin causas registradas"
          }
          cargando={!listo}
        />
        <KpiCard
          etiqueta="Tendencia"
          valor={ultimo ? formatPorcentaje(ultimo.porcentaje) : "—"}
          delta={
            !ultimo || ultimo.diferencia === null
              ? undefined
              : {
                  texto: enPuntos(ultimo.diferencia),
                  direccion: ultimo.diferencia < 0 ? "baja" : "sube",
                  tono: ultimo.diferencia < 0 ? "peligro" : "positivo",
                }
          }
          subtexto={
            ultimo
              ? `${formatMesAnio(ultimo.mes)} contra el mes anterior`
              : "Sin un mes completo con resultados"
          }
          cargando={!listo}
        />
      </KpiRow>
      <div className="grid gap-4 lg:grid-cols-2">
        <SectionCard titulo="Cumplimiento por mes">
          <GraficaBarras
            datos={porMes}
            claveX="etiqueta"
            series={SERIE_CUMPLIMIENTO}
            formatoValor={formatoEje}
            etiqueta={`Cumplimiento por mes de los últimos ${formatCantidad(MESES_DE_CUMPLIMIENTO, "mes", "meses")}`}
            alto={240}
          />
        </SectionCard>
        <SectionCard titulo="Cumplimiento por zona">
          <GraficaBarras
            datos={porZona}
            claveX="etiqueta"
            series={SERIE_CUMPLIMIENTO}
            formatoValor={formatoEje}
            etiqueta="Cumplimiento por zona"
            alto={240}
            horizontal
          />
        </SectionCard>
      </div>
      <SectionCard
        titulo="Por departamento"
        extra={<span className="text-xs text-texto-secundario">{NOTA_UMBRAL}</span>}
        sinPadding
      >
        <DataTable
          columnas={COLUMNAS_DEPARTAMENTO}
          datos={porDepartamento}
          cargando={!listo}
          tamanoPagina={10}
          exportar={{ nombreArchivo: "cumplimiento-por-departamento" }}
          idDeFila={(f) => f.clave}
          ocultarEnMovil={["participaciones"]}
        />
      </SectionCard>
    </div>
  );
}
