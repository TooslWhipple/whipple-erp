"use client";

import { useMemo } from "react";
import { useRouter } from "next/navigation";
import type { ColumnDef } from "@tanstack/react-table";
import { MapPinned } from "lucide-react";

import {
  DataTable,
  EmptyState,
  KpiCard,
  KpiRow,
  Mapa,
  PageHeader,
  SectionCard,
  StatusChip,
} from "@/components/shared";
import { useLista } from "@/nucleo/datos/hooks";
import { formatCantidad, formatNumero } from "@/nucleo/formato";

import { ErrorDeDatos } from "../comercializacion/piezas";
import {
  conteoPorSemaforo,
  filasAnalisisTerreno,
  pinesDeTerrenos,
  poligonosDeGeocercas,
  type FilaAnalisisTerreno,
} from "./analisis-agregados";
import { repoDesarrollos, repoGeocercas } from "./datos/repositorios";
import {
  CRITERIOS_FINCO,
  ETIQUETA_ANALISIS,
  ETIQUETA_TIPO_GEOCERCA,
  TONO_TIPO_GEOCERCA,
  type AnalisisDeTerreno,
} from "./dominio/criterios";
import { TONO_SEMAFORO } from "./dominio/desarrollos";
import type { TipoGeocerca } from "./dominio/tipos";

const TIPOS_GEOCERCA: readonly TipoGeocerca[] = ["INTERES", "PLUSVALIA", "RESTRICCION"];

/** Chip «Terreno: …» con el color del análisis; distinto del semáforo de avance. */
export function ChipDeTerreno({ analisis }: { analisis: AnalisisDeTerreno }) {
  return (
    <StatusChip
      tono={TONO_SEMAFORO[analisis.semaforo]}
      etiqueta={`Terreno: ${ETIQUETA_ANALISIS[analisis.semaforo].toLowerCase()}`}
    />
  );
}

/** Las razones del análisis, de la más grave a la más leve. */
export function RazonesDeTerreno({ analisis }: { analisis: AnalisisDeTerreno }) {
  return (
    <ul
      aria-label="Razones del análisis de terreno"
      className="flex min-w-0 flex-col gap-0.5 text-xs text-texto-secundario"
    >
      {analisis.razones.map((razon) => (
        <li key={razon}>{razon}</li>
      ))}
    </ul>
  );
}

const columnas: ColumnDef<FilaAnalisisTerreno>[] = [
  {
    id: "nombre",
    header: "Desarrollo",
    // Con la ciudad, para que el buscador la encuentre; el CSV lleva solo el nombre.
    accessorFn: (f) => `${f.desarrollo.nombre} ${f.desarrollo.ciudad}`,
    meta: { valorCsv: (f) => f.desarrollo.nombre },
    cell: ({ row }) => (
      <span className="flex min-w-0 flex-col">
        <span className="truncate font-medium text-texto">
          {row.original.desarrollo.nombre}
        </span>
        <span className="text-xs text-texto-secundario">
          {row.original.desarrollo.ciudad}
        </span>
      </span>
    ),
  },
  {
    id: "analisis",
    header: "Análisis",
    accessorFn: (f) => ETIQUETA_ANALISIS[f.analisis.semaforo],
    cell: ({ row }) => <ChipDeTerreno analisis={row.original.analisis} />,
  },
  {
    id: "razones",
    header: "Razones",
    accessorFn: (f) => f.analisis.razones.join(" "),
    cell: ({ row }) => <RazonesDeTerreno analisis={row.original.analisis} />,
  },
  {
    id: "zonas",
    header: "Zonas",
    accessorFn: (f) => f.analisis.zonas.length,
    cell: ({ getValue }) => (
      <span className="tabular-nums">{formatNumero(getValue<number>())}</span>
    ),
    meta: { alinear: "derecha" },
  },
];

/** Los criterios de ejemplo y qué color es cada tipo de zona en el mapa. */
function LeyendaCriterios() {
  return (
    <SectionCard titulo="Criterios de ejemplo de la demo">
      <div className="flex flex-col gap-4 lg:flex-row lg:gap-8">
        <ol aria-label="Criterios del análisis" className="flex flex-col gap-2 text-sm">
          {CRITERIOS_FINCO.map((criterio) => (
            <li key={criterio.semaforo} className="flex flex-wrap items-start gap-2">
              <StatusChip
                tono={TONO_SEMAFORO[criterio.semaforo]}
                etiqueta={ETIQUETA_ANALISIS[criterio.semaforo]}
              />
              <span className="min-w-0 flex-1 text-texto-secundario">
                {criterio.regla}
              </span>
            </li>
          ))}
        </ol>
        <ul
          aria-label="Tipos de zona del mapa"
          className="flex flex-wrap content-start items-center gap-2 text-xs"
        >
          {TIPOS_GEOCERCA.map((tipo) => (
            <li key={tipo}>
              <StatusChip
                tono={TONO_TIPO_GEOCERCA[tipo]}
                etiqueta={ETIQUETA_TIPO_GEOCERCA[tipo]}
              />
            </li>
          ))}
        </ul>
      </div>
    </SectionCard>
  );
}

/**
 * Análisis de terrenos (brief, punto 11): las geocercas sobre el mapa y cada
 * desarrollo como pin del color de su análisis, con la tabla de razones y la
 * leyenda de los criterios de ejemplo. Solo lee: las zonas no se editan aquí.
 */
export function PantallaAnalisisDeTerrenos() {
  const router = useRouter();
  const desarrollos = useLista(repoDesarrollos);
  const geocercas = useLista(repoGeocercas);

  const error = desarrollos.error ?? geocercas.error;
  const cargando = desarrollos.cargando || geocercas.cargando;
  const filas = useMemo(
    () => filasAnalisisTerreno(desarrollos.datos, geocercas.datos),
    [desarrollos.datos, geocercas.datos],
  );
  const pines = useMemo(() => pinesDeTerrenos(filas), [filas]);
  const poligonos = useMemo(
    () => poligonosDeGeocercas(geocercas.datos),
    [geocercas.datos],
  );
  const conteo = conteoPorSemaforo(filas);
  const abrir = (id: string) => router.push(`/inmuebles/terrenos/${id}`);

  return (
    <>
      <PageHeader
        titulo="Análisis de terrenos"
        conteo={filas.length}
        descripcion="Cada desarrollo contra las zonas de interés, plusvalía y restricción del mapa."
      />
      {error ? (
        <ErrorDeDatos error={error} />
      ) : (
        <div className="flex flex-col gap-4">
          <KpiRow>
            <KpiCard
              etiqueta={ETIQUETA_ANALISIS.VERDE}
              valor={formatCantidad(conteo.VERDE, "desarrollo", "desarrollos")}
              tono="positivo"
              subtexto="en zona de interés"
              cargando={cargando}
            />
            <KpiCard
              etiqueta={ETIQUETA_ANALISIS.AMARILLO}
              valor={formatCantidad(conteo.AMARILLO, "desarrollo", "desarrollos")}
              tono={conteo.AMARILLO > 0 ? "alerta" : "neutro"}
              subtexto="fuera de las zonas de interés"
              cargando={cargando}
            />
            <KpiCard
              etiqueta={ETIQUETA_ANALISIS.ROJO}
              valor={formatCantidad(conteo.ROJO, "desarrollo", "desarrollos")}
              tono={conteo.ROJO > 0 ? "peligro" : "neutro"}
              subtexto="dentro de una restricción"
              cargando={cargando}
            />
            <KpiCard
              etiqueta="Zonas en el mapa"
              valor={formatCantidad(geocercas.datos.length, "zona", "zonas")}
              cargando={cargando}
            />
          </KpiRow>
          <Mapa
            pines={pines}
            poligonos={poligonos}
            onSeleccionar={abrir}
            altura={480}
            etiqueta="Mapa de terrenos y zonas"
          />
          <LeyendaCriterios />
          <DataTable
            columnas={columnas}
            datos={filas}
            cargando={cargando}
            idDeFila={(f) => f.desarrollo.id}
            busqueda={{ marcador: "Buscar desarrollo o ciudad" }}
            exportar={{ nombreArchivo: "analisis-de-terrenos" }}
            onFilaClick={(f) => abrir(f.desarrollo.id)}
            vacio={
              <EmptyState
                icono={MapPinned}
                titulo="Todavía no hay desarrollos"
                descripcion="Da de alta un terreno en Terrenos y lotes para analizar su ubicación."
              />
            }
          />
        </div>
      )}
    </>
  );
}
