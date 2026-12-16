"use client";

import { useMemo, useState } from "react";
import { useQueryClient } from "@tanstack/react-query";
import type { ColumnDef } from "@tanstack/react-table";
import { Award } from "lucide-react";

import {
  BarraFiltros,
  BarraProgreso,
  DataTable,
  EmptyState,
  EstadoError,
  KpiCard,
  KpiRow,
  PageHeader,
  PillsFiltro,
  SectionCard,
  StatusChip,
} from "@/components/shared";
import { repoProveedores } from "@/modulos/catalogos";
import { RAIZ_CONSULTAS, useConsulta, useLista } from "@/nucleo/datos/hooks";
import { hoy as hoyReal } from "@/nucleo/fechas";
import { formatNumero, formatPorcentaje } from "@/nucleo/formato";

import { scorecardsDeProveedores } from "../datos/scorecard-datos";
import {
  ETIQUETA_NIVEL_SCORE,
  TONO_NIVEL_SCORE,
  VENTANA_SCORECARD_MESES,
  type ScorecardDeProveedor,
} from "../dominio/scorecard";
import {
  PESTANAS_SCORECARD,
  barraDeMerma,
  conteoPorNivel,
  filtrarPorNivel,
  indicadoresDeScorecard,
  type PestanaScorecard,
} from "./agregados";
import { PanelScorecard } from "./panel-proveedor";

const ETIQUETA_PESTANA: Record<PestanaScorecard, string> = {
  TODOS: "Todos",
  ...ETIQUETA_NIVEL_SCORE,
};

/**
 * Scorecard de proveedores (captura `p24-2` traducida a mercancía), diseño
 * propio por validar con Allan: puntualidad, cumplimiento, daños, merma contra
 * tolerancia y precio contra lista de los últimos seis meses, de toda la
 * empresa. Un proveedor sin órdenes vencidas en la ventana no aparece.
 */
export function PantallaScorecard() {
  const clienteConsultas = useQueryClient();
  const fecha = hoyReal();
  const scorecards = useConsulta(["compras.scorecard", fecha], () =>
    scorecardsDeProveedores(fecha),
  );
  const proveedores = useLista(repoProveedores);
  const [pestana, setPestana] = useState<PestanaScorecard>("TODOS");
  const [seleccionId, setSeleccionId] = useState<string | undefined>(undefined);

  const nombres = useMemo(
    () => new Map(proveedores.datos.map((p) => [p.id, p.nombre])),
    [proveedores.datos],
  );
  const nombreDe = (id: string) => nombres.get(id) ?? id;
  const todos = scorecards.datos ?? [];
  const visibles = filtrarPorNivel(todos, pestana);
  const conteo = conteoPorNivel(todos);
  const indicadores = indicadoresDeScorecard(todos);
  const seleccionado = todos.find((s) => s.proveedorId === seleccionId);

  const porcentajeOSinDato = (valor: number | null) =>
    valor === null ? "Sin dato" : formatPorcentaje(valor);

  const columnas: ColumnDef<ScorecardDeProveedor>[] = [
    { id: "proveedor", header: "Proveedor", accessorFn: (s) => nombreDe(s.proveedorId) },
    { id: "clase", header: "Clase", accessorFn: (s) => s.clase },
    {
      id: "ordenes",
      header: "Órdenes",
      accessorFn: (s) => s.ordenes,
      meta: { alinear: "derecha" },
    },
    {
      id: "puntualidad",
      header: "Puntualidad",
      accessorFn: (s) => s.puntualidad,
      cell: ({ row }) => formatPorcentaje(row.original.puntualidad),
      meta: { alinear: "derecha", valorCsv: (s) => formatPorcentaje(s.puntualidad) },
    },
    {
      id: "cumplimiento",
      header: "Cumplimiento",
      accessorFn: (s) => s.cumplimiento,
      cell: ({ row }) => formatPorcentaje(row.original.cumplimiento),
      meta: { alinear: "derecha", valorCsv: (s) => formatPorcentaje(s.cumplimiento) },
    },
    {
      id: "danos",
      header: "Daños",
      accessorFn: (s) => s.tasaDeDanos ?? -1,
      cell: ({ row }) => porcentajeOSinDato(row.original.tasaDeDanos),
      meta: { alinear: "derecha", valorCsv: (s) => porcentajeOSinDato(s.tasaDeDanos) },
    },
    {
      id: "merma",
      header: "Merma vs tolerancia",
      accessorFn: (s) => s.merma,
      cell: ({ row }) => {
        const barra = barraDeMerma(row.original);
        return (
          <span className="flex flex-col gap-1">
            <BarraProgreso
              valor={barra.valor}
              tono={barra.tono}
              etiqueta={`Merma ${formatPorcentaje(row.original.merma)} contra ${formatPorcentaje(row.original.tolerancia)}`}
            />
            <span className="text-xs text-texto-secundario tabular-nums">
              {formatPorcentaje(row.original.merma)} /{" "}
              {formatPorcentaje(row.original.tolerancia, 0)}
            </span>
          </span>
        );
      },
      meta: { valorCsv: (s) => formatPorcentaje(s.merma) },
    },
    {
      id: "precio",
      header: "Precio vs lista",
      accessorFn: (s) => s.precioVsLista ?? 0,
      cell: ({ row }) => porcentajeOSinDato(row.original.precioVsLista),
      meta: { alinear: "derecha", valorCsv: (s) => porcentajeOSinDato(s.precioVsLista) },
    },
    {
      id: "score",
      header: "Puntaje",
      accessorFn: (s) => s.score,
      cell: ({ row }) => (
        <span className="inline-flex items-center gap-2">
          <span className="font-semibold tabular-nums">{row.original.score}</span>
          <StatusChip
            tono={TONO_NIVEL_SCORE[row.original.nivel]}
            etiqueta={ETIQUETA_NIVEL_SCORE[row.original.nivel]}
          />
        </span>
      ),
      meta: { valorCsv: (s) => String(s.score) },
    },
  ];

  return (
    <>
      <PageHeader
        titulo="Scorecard de proveedores"
        conteo={todos.length}
        descripcion={`Desempeño de los últimos ${VENTANA_SCORECARD_MESES} meses en todas las sucursales. Diseño propio, por validar con Allan.`}
      />

      <KpiRow>
        <KpiCard
          etiqueta="Proveedores evaluados"
          valor={formatNumero(indicadores.evaluados)}
          cargando={scorecards.cargando}
        />
        <KpiCard
          etiqueta="Puntaje promedio"
          valor={formatNumero(indicadores.promedio)}
          cargando={scorecards.cargando}
        />
        <KpiCard
          etiqueta="Proveedores en rojo"
          valor={formatNumero(indicadores.rojos)}
          tono={indicadores.rojos > 0 ? "peligro" : "neutro"}
          cargando={scorecards.cargando}
        />
        <KpiCard
          etiqueta="Alertas abiertas"
          valor={formatNumero(indicadores.alertas)}
          tono={indicadores.alertas > 0 ? "alerta" : "neutro"}
          cargando={scorecards.cargando}
        />
      </KpiRow>

      {scorecards.error ? (
        <EstadoError
          error={scorecards.error}
          onReintentar={() =>
            void clienteConsultas.invalidateQueries({ queryKey: [RAIZ_CONSULTAS] })
          }
        />
      ) : (
        <SectionCard titulo={`Últimos ${VENTANA_SCORECARD_MESES} meses`}>
          <div className="flex flex-col gap-3">
            <BarraFiltros>
              <PillsFiltro<PestanaScorecard>
                etiqueta="Nivel del puntaje"
                valor={pestana}
                onChange={setPestana}
                opciones={PESTANAS_SCORECARD.map((p) => ({
                  valor: p,
                  etiqueta: ETIQUETA_PESTANA[p],
                  conteo: conteo[p],
                }))}
              />
            </BarraFiltros>
            <DataTable
              columnas={columnas}
              datos={visibles}
              cargando={scorecards.cargando}
              idDeFila={(s) => s.proveedorId}
              filaActivaId={seleccionId}
              onFilaClick={(s) => setSeleccionId(s.proveedorId)}
              exportar={{ nombreArchivo: "scorecard-de-proveedores" }}
              ocultarEnMovil={["clase", "ordenes", "cumplimiento", "danos", "precio"]}
              vacio={
                <EmptyState
                  icono={Award}
                  titulo="Sin proveedores evaluados"
                  descripcion="Un proveedor aparece cuando tiene órdenes vencidas o recibidas en la ventana."
                />
              }
            />
          </div>
        </SectionCard>
      )}

      {seleccionado ? (
        <PanelScorecard
          scorecard={seleccionado}
          nombre={nombreDe(seleccionado.proveedorId)}
          hoy={fecha}
          onCerrar={() => setSeleccionId(undefined)}
        />
      ) : null}
    </>
  );
}
