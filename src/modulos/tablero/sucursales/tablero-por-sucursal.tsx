"use client";

import { useState } from "react";
import Link from "next/link";
import { useQueryClient } from "@tanstack/react-query";
import type { ColumnDef } from "@tanstack/react-table";
import { ArrowRight, Building2, CheckCheck } from "lucide-react";

import { useEsAccesible } from "@/components/layout/use-es-accesible";
import {
  DataTable,
  EmptyState,
  EstadoError,
  KpiCard,
  KpiRow,
  MoneyAmount,
  PageHeader,
  SectionCard,
} from "@/components/shared";
import { FONDO_TONO } from "@/components/shared/status-chip";
import { Button } from "@/components/ui/button";
import { Skeleton } from "@/components/ui/skeleton";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { MODULOS } from "@/modulos/registro";
import { cn } from "@/lib/utils";
import { RAIZ_CONSULTAS, useConsulta } from "@/nucleo/datos/hooks";
import { sumar } from "@/nucleo/dinero";
import { hoy as hoyReal } from "@/nucleo/fechas";
import { formatFecha, formatMoneda, formatPorcentaje } from "@/nucleo/formato";
import { useConfiguracion } from "@/nucleo/modulos/configuracion";
import { resolverRuta } from "@/nucleo/modulos/rutas";
import { solucionDe } from "@/nucleo/modulos/soluciones";

import {
  ETIQUETA_FUENTE_DE_COSTO,
  FRACCION_EN_EVALUACION,
  SOLUCION_FUENTE_DE_COSTO,
  UMBRAL_COMBUSTIBLE,
  etiquetaDeUtilidad,
  fuentesApagadas,
  textoDePlazas,
  type FilaDeSucursal,
  type InsightDeSucursal,
} from "./agregados";
import { DetalleDeCosto } from "./detalle-de-costo";
import { leerComparativo } from "./lectura";
import { ReglasDelTablero } from "./reglas";

const PESTANAS = ["comparativo", "reglas"] as const;
type Pestana = (typeof PESTANAS)[number];

/** Columnas que se ocultan bajo 1024 px: de la quinta en adelante. */
const OCULTAS_EN_MOVIL = ["costoSobreVenta", "plazas"];

function TarjetaDeInsight({ insight }: { insight: InsightDeSucursal }) {
  const pantalla = resolverRuta(insight.ruta, MODULOS)?.item.etiqueta;
  return (
    <li className="flex items-stretch gap-3 rounded-md border border-borde bg-superficie">
      <span
        aria-hidden
        className={cn("w-1 shrink-0 rounded-l-md", FONDO_TONO[insight.severidad])}
      />
      <div className="flex min-w-0 flex-1 flex-col gap-1 py-2.5 pr-3">
        <span className="text-sm font-medium text-texto">{insight.titulo}</span>
        <span className="text-sm break-words text-texto-secundario">{insight.texto}</span>
        <Link
          href={insight.ruta}
          className="inline-flex items-center gap-1 self-start text-sm font-medium text-marca hover:underline"
        >
          Abrir {pantalla ?? insight.ruta}
          <ArrowRight aria-hidden className="size-3.5" />
        </Link>
      </div>
    </li>
  );
}

/** Las columnas del comparativo; la utilidad dice qué costos no descuenta. */
function columnasDelComparativo(etiquetaUtilidad: string): ColumnDef<FilaDeSucursal>[] {
  return [
    {
      id: "sucursal",
      header: "Sucursal",
      accessorFn: (f) => f.nombre,
      cell: ({ row }) => (
        <span className="font-medium text-texto">{row.original.nombre}</span>
      ),
    },
    {
      id: "venta",
      header: "Venta",
      accessorFn: (f) => f.venta,
      cell: ({ row }) => <MoneyAmount valor={row.original.venta} />,
    },
    {
      id: "costo",
      header: "Costo",
      accessorFn: (f) => f.costo,
      cell: ({ row }) => <MoneyAmount valor={row.original.costo} />,
    },
    {
      id: "utilidad",
      header: etiquetaUtilidad,
      accessorFn: (f) => f.utilidad,
      cell: ({ row }) => <MoneyAmount valor={row.original.utilidad} conSigno />,
    },
    {
      id: "costoSobreVenta",
      header: "Costo / venta",
      accessorFn: (f) => f.costoSobreVenta ?? Number.POSITIVE_INFINITY,
      cell: ({ row }) =>
        row.original.costoSobreVenta === null ? (
          <span className="text-texto-terciario">—</span>
        ) : (
          <span className="tabular-nums">
            {formatPorcentaje(row.original.costoSobreVenta)}
          </span>
        ),
    },
    {
      id: "plazas",
      header: "Plazas",
      accessorFn: (f) => textoDePlazas(f.resumenDePlazas),
    },
  ];
}

/**
 * Tablero por sucursal (captura p19-2, decisiones 4 a 8 del sub-plan 17):
 * el pulso de la operación con sus insights, el comparativo de los últimos 30 días
 * de menor a mayor utilidad y la pestaña «Reglas» con los umbrales.
 */
export function PantallaTableroPorSucursal() {
  const clienteConsultas = useQueryClient();
  const { solucionesActivas } = useConfiguracion();
  const esAccesible = useEsAccesible();
  const hoy = hoyReal();
  const [pestana, setPestana] = useState<Pestana>("comparativo");
  const [seleccionId, setSeleccionId] = useState<string | undefined>(undefined);
  const consulta = useConsulta(["tablero", "sucursales", hoy, solucionesActivas], () =>
    leerComparativo(hoy),
  );

  const comparativo = consulta.datos;
  const filas = comparativo?.filas ?? [];
  const insights = (comparativo?.insights ?? []).filter(
    (insight) =>
      solucionesActivas.includes(insight.solucion) && esAccesible(insight.ruta),
  );
  const seleccionada = filas.find((f) => f.id === seleccionId);
  const apagadas = fuentesApagadas(solucionesActivas);
  const etiquetaUtilidad = etiquetaDeUtilidad(apagadas);

  return (
    <>
      <PageHeader
        titulo="Tablero por sucursal"
        descripcion={
          comparativo
            ? `Últimos 30 días: del ${formatFecha(comparativo.periodo.desde)} al ${formatFecha(comparativo.periodo.hasta)}. Venta, costo y utilidad de cada sucursal, de la que menos deja a la que más.`
            : "Venta, costo y utilidad de cada sucursal en los últimos 30 días."
        }
      />
      <Tabs
        value={pestana}
        onValueChange={(valor) =>
          setPestana(PESTANAS.find((p) => p === valor) ?? "comparativo")
        }
      >
        <TabsList>
          <TabsTrigger value="comparativo">Comparativo</TabsTrigger>
          <TabsTrigger value="reglas">Reglas</TabsTrigger>
        </TabsList>
        <TabsContent value="comparativo" className="flex flex-col gap-4">
          {consulta.error ? (
            <EstadoError
              error={consulta.error}
              onReintentar={() =>
                void clienteConsultas.invalidateQueries({ queryKey: [RAIZ_CONSULTAS] })
              }
            />
          ) : (
            <>
              <KpiRow>
                <KpiCard
                  etiqueta="Venta de 30 días"
                  valor={formatMoneda(sumar(filas.map((f) => f.venta)))}
                  cargando={consulta.cargando}
                />
                <KpiCard
                  etiqueta="Costo de 30 días"
                  valor={formatMoneda(sumar(filas.map((f) => f.costo)))}
                  cargando={consulta.cargando}
                />
                <KpiCard
                  etiqueta={etiquetaDeUtilidad(apagadas, "Utilidad de 30 días")}
                  valor={
                    <MoneyAmount valor={sumar(filas.map((f) => f.utilidad))} conSigno />
                  }
                  cargando={consulta.cargando}
                />
              </KpiRow>

              <SectionCard titulo="Pulso de la operación">
                {consulta.cargando ? (
                  <Skeleton className="h-24 w-full" />
                ) : insights.length === 0 ? (
                  <EmptyState
                    icono={CheckCheck}
                    titulo="Sin focos rojos en los últimos 30 días"
                    descripcion="Aquí salen las plazas que no justifican su costo, el combustible alto y la capacitación incompleta."
                  />
                ) : (
                  <ul className="grid gap-2 lg:grid-cols-2">
                    {insights.map((insight) => (
                      <TarjetaDeInsight key={insight.id} insight={insight} />
                    ))}
                  </ul>
                )}
              </SectionCard>

              <SectionCard titulo="Comparativo por sucursal" sinPadding>
                <DataTable
                  columnas={columnasDelComparativo(etiquetaUtilidad)}
                  datos={filas}
                  cargando={consulta.cargando}
                  idDeFila={(f) => f.id}
                  filaActivaId={seleccionada?.id}
                  onFilaClick={(f) => setSeleccionId(f.id)}
                  ocultarEnMovil={OCULTAS_EN_MOVIL}
                  vacio={
                    <EmptyState
                      icono={Building2}
                      titulo="Sin sucursales activas"
                      descripcion="El comparativo tiene una fila por sucursal activa."
                    />
                  }
                />
                <div className="flex flex-col gap-1 border-t border-borde px-4 py-3 text-xs text-texto-secundario">
                  {comparativo ? (
                    <p>
                      Una plaza es ok con {formatMoneda(comparativo.ventaMinima)} de venta
                      al mes; eval. arriba del{" "}
                      {formatPorcentaje(FRACCION_EN_EVALUACION, 0)} de esa venta; por
                      debajo, ruta si el combustible pasa del{" "}
                      {formatPorcentaje(UMBRAL_COMBUSTIBLE)} de la venta y, si no, no
                      justifica.{" "}
                      <Button
                        type="button"
                        variant="link"
                        size="sm"
                        className="h-auto p-0 text-xs"
                        onClick={() => setPestana("reglas")}
                      >
                        Ver las reglas
                      </Button>
                    </p>
                  ) : null}
                  {apagadas.map((fuente) => (
                    <p key={fuente}>
                      {ETIQUETA_FUENTE_DE_COSTO[fuente]}: sin dato, «
                      {solucionDe(SOLUCION_FUENTE_DE_COSTO[fuente]).nombre}» está apagada
                      y no suma al costo.
                    </p>
                  ))}
                </div>
              </SectionCard>
            </>
          )}
        </TabsContent>
        <TabsContent value="reglas">
          <ReglasDelTablero />
        </TabsContent>
      </Tabs>
      <DetalleDeCosto
        fila={seleccionada}
        etiquetaUtilidad={etiquetaUtilidad}
        onCerrar={() => setSeleccionId(undefined)}
      />
    </>
  );
}
