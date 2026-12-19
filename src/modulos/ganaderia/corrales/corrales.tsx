"use client";

import { useState } from "react";
import { useQueryClient } from "@tanstack/react-query";
import type { ColumnDef } from "@tanstack/react-table";
import { Beef } from "lucide-react";

import {
  DataTable,
  EmptyState,
  EstadoError,
  KpiCard,
  KpiRow,
  PageHeader,
  SectionCard,
  StatusChip,
} from "@/components/shared";
import { RAIZ_CONSULTAS, useLista } from "@/nucleo/datos/hooks";
import { hoy as hoyReal } from "@/nucleo/fechas";
import {
  formatCantidad,
  formatKilos,
  formatNumero,
  formatPorcentaje,
} from "@/nucleo/formato";

import { ChipDeMargen } from "../comun/piezas";
import {
  repoCiclos,
  repoConsumos,
  repoCorrales,
  repoListasDePrecio,
  repoPesajes,
  repoProveedoresDeGanado,
} from "../datos/repositorios";
import { pesajeDeReimplante } from "../dominio/proyeccion";
import {
  cicloElegidoAlCargar,
  expedienteDelCiclo,
  filasDeCiclos,
  indicadoresDeCorrales,
  SIN_PRECIO,
  type DatosDeCorrales,
  type FilaDeCiclo,
} from "./agregados";
import { ExpedienteCiclo } from "./expediente";

const COLUMNAS: ColumnDef<FilaDeCiclo>[] = [
  {
    id: "folio",
    header: "Folio",
    accessorFn: (f) => f.ciclo.folio,
    cell: ({ row }) => (
      <span className="font-mono whitespace-nowrap tabular-nums">
        {row.original.ciclo.folio}
      </span>
    ),
  },
  {
    id: "corral",
    header: "Corral",
    accessorFn: (f) => f.corral,
    cell: ({ row }) => (
      <span className="font-medium text-texto">{row.original.corral}</span>
    ),
  },
  { id: "proveedor", header: "Proveedor", accessorFn: (f) => f.proveedor },
  { id: "clase", header: "Clase y zona", accessorFn: (f) => f.claseYZona },
  {
    id: "dia",
    header: "Día",
    accessorFn: (f) => f.dia,
    cell: ({ row }) => (
      <span className="whitespace-nowrap tabular-nums">{row.original.diaTexto}</span>
    ),
    meta: { etiquetaCsv: "Día del ciclo" },
  },
  {
    id: "ultimo",
    header: "Último peso real",
    accessorFn: (f) => f.ultimoPeso ?? 0,
    cell: ({ row }) =>
      row.original.ultimoPeso === undefined ? (
        "—"
      ) : (
        <span className="tabular-nums">{formatKilos(row.original.ultimoPeso)}</span>
      ),
    meta: { alinear: "derecha", etiquetaCsv: "Último peso real (kg)" },
  },
  {
    id: "final",
    header: "Peso final proyectado",
    accessorFn: (f) => f.pesoFinal.actual,
    cell: ({ row }) => (
      <span className="tabular-nums">{formatKilos(row.original.pesoFinal.actual)}</span>
    ),
    meta: { alinear: "derecha", etiquetaCsv: "Peso final proyectado (kg)" },
  },
  {
    id: "margen",
    header: "Margen proyectado",
    accessorFn: (f) => (f.margen === undefined ? SIN_PRECIO : formatPorcentaje(f.margen)),
    cell: ({ row }) =>
      row.original.margen === undefined ? (
        <StatusChip tono="neutro" etiqueta={SIN_PRECIO} />
      ) : (
        <ChipDeMargen margen={row.original.margen} clase={row.original.ciclo.clase} />
      ),
  },
];

/**
 * Corrales y proyección (pasos 7 y 8 del sub-plan 19): los ciclos abiertos
 * con su peso y margen proyectados y, debajo, el expediente del elegido. Al
 * cargar se elige el primero con margen bajo el objetivo, o el primero.
 */
export function PantallaCorrales() {
  const clienteConsultas = useQueryClient();
  const hoy = hoyReal();
  const ciclos = useLista(repoCiclos);
  const corrales = useLista(repoCorrales);
  const proveedores = useLista(repoProveedoresDeGanado);
  const pesajes = useLista(repoPesajes);
  const consumos = useLista(repoConsumos);
  const listas = useLista(repoListasDePrecio);
  const [elegidoId, setElegidoId] = useState<string>();

  const todas = [ciclos, corrales, proveedores, pesajes, consumos, listas];
  const cargando = todas.some((lista) => lista.cargando);
  const error = todas.find((lista) => lista.error)?.error ?? null;
  const listo = !cargando && error === null;

  const datos: DatosDeCorrales = {
    ciclos: ciclos.datos,
    corrales: corrales.datos,
    proveedores: proveedores.datos,
    pesajes: pesajes.datos,
    consumos: consumos.datos,
    listas: listas.datos,
  };
  const filas = listo ? filasDeCiclos(datos, hoy) : [];
  const indicadores = indicadoresDeCorrales(filas);
  // Un elegido que ya no está a la vista (otra sucursal) cede al de por omisión.
  const seleccionId = filas.some((f) => f.ciclo.id === elegidoId)
    ? elegidoId
    : cicloElegidoAlCargar(filas);
  const seleccionado = filas.find((f) => f.ciclo.id === seleccionId)?.ciclo;

  return (
    <>
      <PageHeader
        titulo="Corrales y proyección"
        conteo={listo ? filas.length : undefined}
        descripcion="Cada corral con su ciclo, la curva proyectada contra la real, el recálculo al reimplante y el margen proyectado."
      />
      {error ? (
        <EstadoError
          error={error}
          onReintentar={() =>
            void clienteConsultas.invalidateQueries({ queryKey: [RAIZ_CONSULTAS] })
          }
        />
      ) : listo && filas.length === 0 ? (
        <EmptyState
          icono={Beef}
          titulo="Sin ciclos abiertos"
          descripcion="Cuando un corral reciba ganado, aquí verás su ciclo con la proyección de peso y margen."
        />
      ) : (
        <div className="flex flex-col gap-4">
          <KpiRow>
            <KpiCard
              etiqueta="Ciclos abiertos"
              valor={formatNumero(indicadores.abiertos)}
              cargando={!listo}
            />
            <KpiCard
              etiqueta="Cabezas en engorda"
              valor={formatNumero(indicadores.cabezas)}
              cargando={!listo}
            />
            <KpiCard
              etiqueta="Peso final proyectado promedio"
              valor={formatKilos(indicadores.pesoFinalPromedio)}
              subtexto="Por cabeza"
              cargando={!listo}
            />
            <KpiCard
              etiqueta="Margen proyectado promedio"
              valor={
                indicadores.conPrecio === 0
                  ? SIN_PRECIO
                  : formatPorcentaje(indicadores.margenPromedio)
              }
              subtexto={
                listo
                  ? `De ${formatCantidad(indicadores.conPrecio, "ciclo con precio vigente", "ciclos con precio vigente")}`
                  : undefined
              }
              cargando={!listo}
            />
          </KpiRow>
          <SectionCard sinPadding>
            <DataTable
              columnas={COLUMNAS}
              datos={filas}
              cargando={!listo}
              busqueda={{ marcador: "Buscar por folio, corral o proveedor" }}
              exportar={{ nombreArchivo: "ciclos-abiertos" }}
              idDeFila={(f) => f.ciclo.id}
              filaActivaId={seleccionId}
              onFilaClick={(f) => setElegidoId(f.ciclo.id)}
              ocultarEnMovil={["dia", "ultimo", "final", "margen"]}
            />
          </SectionCard>
          {listo && seleccionado ? (
            <ExpedienteCiclo
              key={seleccionado.id}
              ciclo={seleccionado}
              expediente={expedienteDelCiclo(seleccionado, datos, hoy)}
              conReimplante={
                pesajeDeReimplante(seleccionado, pesajes.datos) !== undefined
              }
              hoy={hoy}
            />
          ) : null}
        </div>
      )}
    </>
  );
}
