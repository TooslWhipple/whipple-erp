"use client";

import { useState, type ReactNode } from "react";
import type { ColumnDef } from "@tanstack/react-table";
import { FolderKanban } from "lucide-react";

import {
  DataTable,
  EmptyState,
  KpiCard,
  KpiRow,
  MoneyAmount,
  SectionCard,
} from "@/components/shared";
import { formatMonedaCompacta, formatPorcentaje } from "@/nucleo/formato";

import type { ResultadoProyecto } from "../dominio/resultado-por-proyecto";
import { totalesPorProyecto } from "./agregados";

function importe(
  clave: "ingreso" | "egreso" | "utilidad" | "cobrado" | "pagado",
  header: string,
  conSigno = false,
): ColumnDef<ResultadoProyecto> {
  return {
    id: clave,
    header,
    accessorFn: (renglon) => renglon[clave],
    cell: ({ row }) => <MoneyAmount valor={row.original[clave]} conSigno={conSigno} />,
    meta: { alinear: "derecha" },
  };
}

const COLUMNAS: ColumnDef<ResultadoProyecto>[] = [
  {
    id: "proyecto",
    header: "Proyecto",
    accessorFn: (renglon) => `${renglon.clave} ${renglon.nombre}`,
    cell: ({ row }) => (
      <span className="flex min-w-0 flex-col">
        <span className="truncate font-medium">{row.original.nombre}</span>
        <span className="font-mono text-xs text-texto-secundario">
          {row.original.clave}
        </span>
      </span>
    ),
  },
  importe("ingreso", "Ingreso"),
  importe("egreso", "Egreso"),
  importe("utilidad", "Utilidad", true),
  {
    id: "margen",
    header: "Margen",
    accessorFn: (renglon) => renglon.margen,
    cell: ({ row }) => (
      <span className="tabular-nums">{formatPorcentaje(row.original.margen)}</span>
    ),
    meta: { alinear: "derecha" },
  },
  importe("cobrado", "Cobrado (con IVA)"),
  importe("pagado", "Pagado (con IVA)"),
];

/**
 * Resultado operativo por proyecto (sale de finanzas, sin IVA): ingreso,
 * egreso, utilidad y margen; cobrado y pagado con IVA; y el desglose por
 * categoría del proyecto elegido.
 */
export function PestanaPorProyecto({
  renglones,
  cargando,
  nombreArchivo,
  accionVacia,
}: {
  renglones: ResultadoProyecto[];
  cargando: boolean;
  nombreArchivo: string;
  /** Acción del estado vacío (ir a capturar), si el rol puede. */
  accionVacia?: ReactNode;
}) {
  const [elegidoId, setElegidoId] = useState<string | null>(null);
  const elegido =
    renglones.find((renglon) => renglon.proyectoId === elegidoId) ?? renglones[0];
  const totales = totalesPorProyecto(renglones);

  return (
    <div className="flex flex-col gap-6">
      <KpiRow>
        <KpiCard
          etiqueta="Ingreso"
          valor={formatMonedaCompacta(totales.ingreso)}
          subtexto="Sin IVA"
          cargando={cargando}
        />
        <KpiCard
          etiqueta="Egreso"
          valor={formatMonedaCompacta(totales.egreso)}
          subtexto="Sin IVA"
          cargando={cargando}
        />
        <KpiCard
          etiqueta="Utilidad"
          valor={formatMonedaCompacta(totales.utilidad)}
          subtexto={`Margen de ${formatPorcentaje(totales.margen)}`}
          tono={totales.utilidad < 0 ? "peligro" : "positivo"}
          cargando={cargando}
        />
      </KpiRow>
      <DataTable
        columnas={COLUMNAS}
        datos={renglones}
        cargando={cargando}
        idDeFila={(renglon) => renglon.proyectoId}
        busqueda={{ marcador: "Buscar proyecto" }}
        exportar={{ nombreArchivo }}
        onFilaClick={(renglon) => setElegidoId(renglon.proyectoId)}
        filaActivaId={elegido?.proyectoId}
        ocultarEnMovil={["cobrado", "pagado", "egreso"]}
        vacio={
          <EmptyState
            icono={FolderKanban}
            titulo="Sin cuentas de proyectos en el periodo"
            descripcion="Cuando haya cuentas por cobrar o por pagar ligadas a un proyecto, verás aquí su resultado."
            accion={accionVacia}
          />
        }
      />
      {elegido && !cargando ? (
        <SectionCard titulo={`Desglose por categoría de ${elegido.clave}`}>
          <dl className="grid gap-x-8 gap-y-1 text-sm sm:grid-cols-2">
            {(["INGRESO", "EGRESO"] as const).map((tipo) => {
              const categorias = elegido.categorias.filter((c) => c.tipo === tipo);
              return (
                <div key={tipo} className="flex flex-col gap-1">
                  <dt className="pb-1 text-xs font-medium text-texto-secundario">
                    {tipo === "INGRESO" ? "Ingresos" : "Egresos"}
                  </dt>
                  {categorias.length === 0 ? (
                    <dd className="text-texto-terciario">Sin movimientos</dd>
                  ) : (
                    categorias.map((categoria) => (
                      <dd
                        key={`${tipo}-${categoria.categoriaId ?? "sin"}`}
                        className="flex justify-between gap-3"
                      >
                        <span className="truncate">{categoria.nombre}</span>
                        <MoneyAmount valor={categoria.monto} />
                      </dd>
                    ))
                  )}
                </div>
              );
            })}
          </dl>
        </SectionCard>
      ) : null}
    </div>
  );
}
