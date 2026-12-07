"use client";

import { useMemo, useState } from "react";
import type { ColumnDef } from "@tanstack/react-table";
import { FileSignature, Gavel } from "lucide-react";

import {
  BarraProgreso,
  DataTable,
  EmptyState,
  MoneyAmount,
  StatusChip,
} from "@/components/shared";
import { Button } from "@/components/ui/button";
import { ETIQUETA_PARTIDA } from "@/modulos/catalogos";
import { formatPorcentaje } from "@/nucleo/formato";
import { usePermiso } from "@/nucleo/sesion/use-sesion";

import {
  ETIQUETA_ESTADO_CONTRATO,
  TONO_ESTADO_CONTRATO,
  filasContratos,
  type FilaContrato,
} from "./agregados";
import type { ContextoExpediente } from "./contexto";
import { PanelContrato } from "./panel-contrato";

/** Contratos de obra del proyecto con su avance; la fila abre el detalle. */
export function PestanaContratos({
  contratos,
  cortes,
  estimaciones,
  proveedores,
  hoy,
  contratoEnfocadoId,
  abrirPestana,
}: ContextoExpediente) {
  const puedeLicitar = usePermiso("obra.licitaciones.gestionar");
  const [abiertoId, setAbiertoId] = useState<string | null>(contratoEnfocadoId);
  const filas = useMemo(
    () => filasContratos(contratos, cortes, estimaciones, proveedores, hoy),
    [contratos, cortes, estimaciones, proveedores, hoy],
  );
  const abierta = filas.find((f) => f.contrato.id === abiertoId);

  const columnas: ColumnDef<FilaContrato>[] = [
    {
      id: "folio",
      header: "Folio",
      accessorFn: (f) => f.contrato.folio,
      cell: ({ getValue }) => (
        <span className="font-mono text-xs whitespace-nowrap">{getValue<string>()}</span>
      ),
    },
    {
      id: "partida",
      header: "Partida",
      accessorFn: (f) => ETIQUETA_PARTIDA[f.contrato.partida],
    },
    {
      id: "contratista",
      header: "Contratista",
      accessorFn: (f) => f.contratista,
      cell: ({ getValue }) => (
        <span className="block truncate text-texto-secundario">{getValue<string>()}</span>
      ),
    },
    {
      id: "monto",
      header: "Monto",
      accessorFn: (f) => f.monto,
      cell: ({ getValue }) => <MoneyAmount valor={getValue<number>()} />,
      meta: { alinear: "derecha" },
    },
    {
      id: "anticipo",
      header: "Anticipo",
      accessorFn: (f) => f.anticipo,
      cell: ({ getValue }) => <MoneyAmount valor={getValue<number>()} />,
      meta: { alinear: "derecha" },
    },
    {
      id: "fondo",
      header: "Fondo de garantía",
      accessorFn: (f) => f.contrato.fondoGarantiaPct,
      cell: ({ getValue }) => (
        <span className="tabular-nums">{formatPorcentaje(getValue<number>(), 0)}</span>
      ),
      meta: {
        alinear: "derecha",
        valorCsv: (f) => formatPorcentaje(f.contrato.fondoGarantiaPct, 0),
      },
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
      id: "estado",
      header: "Estado",
      accessorFn: (f) => ETIQUETA_ESTADO_CONTRATO[f.estado],
      cell: ({ row }) => (
        <StatusChip
          tono={TONO_ESTADO_CONTRATO[row.original.estado]}
          etiqueta={ETIQUETA_ESTADO_CONTRATO[row.original.estado]}
        />
      ),
    },
  ];

  return (
    <>
      <DataTable
        columnas={columnas}
        datos={filas}
        idDeFila={(f) => f.contrato.id}
        busqueda={{ marcador: "Buscar por folio, partida o contratista" }}
        exportar={{ nombreArchivo: "contratos-de-obra" }}
        onFilaClick={(f) => setAbiertoId(f.contrato.id)}
        filaActivaId={abierta?.contrato.id}
        ocultarEnMovil={["anticipo", "fondo", "contratista"]}
        vacio={
          <EmptyState
            icono={FileSignature}
            titulo="Sin contratos de obra"
            descripcion="Los contratos nacen al adjudicar una licitación con catálogo."
            accion={
              puedeLicitar ? (
                <Button variant="outline" onClick={() => abrirPestana("licitaciones")}>
                  <Gavel aria-hidden />
                  Ir a licitaciones
                </Button>
              ) : undefined
            }
          />
        }
      />
      <PanelContrato fila={abierta} cortes={cortes} onCerrar={() => setAbiertoId(null)} />
    </>
  );
}
