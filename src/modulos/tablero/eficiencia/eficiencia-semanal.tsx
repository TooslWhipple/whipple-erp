"use client";

import { useState } from "react";
import { useQueryClient } from "@tanstack/react-query";
import type { ColumnDef } from "@tanstack/react-table";
import { CalendarRange } from "lucide-react";

import {
  BarraFiltros,
  DataTable,
  EmptyState,
  EstadoError,
  ListaDesplegable,
  PageHeader,
  PillsFiltro,
  SectionCard,
  StatusChip,
} from "@/components/shared";
import { repoServicios, zonasDe } from "@/modulos/proyectos";
import { RAIZ_CONSULTAS, useLista } from "@/nucleo/datos/hooks";
import { hoy as hoyReal } from "@/nucleo/fechas";
import { formatFecha, formatNumero, formatPorcentaje } from "@/nucleo/formato";
import { useZonaPorSucursal } from "@/nucleo/sesion/use-por-sucursal";
import { usePermiso } from "@/nucleo/sesion/use-sesion";

import {
  CLAVE_FILA_GENERAL,
  ETIQUETA_PESTANA_DE_EFICIENCIA,
  PESTANAS_DE_EFICIENCIA,
  REGLA_DE_EFICIENCIA,
  matrizDeEficiencia,
  nombreDeArchivoDeEficiencia,
  puntosDeDelta,
  semanasDeEficiencia,
  tonoDeCelda,
  type FilaDeEficiencia,
  type PestanaDeEficiencia,
} from "./dominio/eficiencia";

/** Valor de «todas las regiones» en la lista. */
const TODAS = "TODAS";

/** Semanas que se ven en el teléfono: las más recientes. */
const SEMANAS_EN_MOVIL = 3;

const OPCIONES_PESTANA = PESTANAS_DE_EFICIENCIA.map((pestana) => ({
  valor: pestana,
  etiqueta: ETIQUETA_PESTANA_DE_EFICIENCIA[pestana],
}));

/** El Δ con flecha y signo escritos (no solo color), en puntos. */
function Delta({ delta }: { delta: number | null }) {
  if (delta === null) return <span className="text-texto-secundario">—</span>;
  const puntos = puntosDeDelta(delta);
  const flecha = puntos > 0 ? "▲" : puntos < 0 ? "▼" : "=";
  const signo = puntos > 0 ? "+" : puntos < 0 ? "−" : "";
  return (
    <span
      className={
        puntos > 0 ? "text-exito" : puntos < 0 ? "text-peligro" : "text-texto-secundario"
      }
    >
      <span aria-hidden>{flecha} </span>
      <span className="tabular-nums">
        {signo}
        {formatNumero(Math.abs(puntos))} pts
      </span>
    </span>
  );
}

/**
 * Eficiencia semanal por línea (captura p06-1, decisión 7 del sub-plan 16):
 * etapas cumplidas a tiempo sobre etapas programadas, por región y semana,
 * con la fila General ponderada, el Δ de la última semana y la meta. Cada
 * celda se pinta contra la meta.
 */
export function PantallaEficienciaSemanal() {
  const clienteConsultas = useQueryClient();
  const puedeExportar = usePermiso("tablero.eficiencia.exportar");
  const servicios = useLista(repoServicios);
  const hoy = hoyReal();
  const [pestana, setPestana] = useState<PestanaDeEficiencia>("GENERAL");
  const zonas = zonasDe(servicios.datos);
  const [zona, setZona] = useZonaPorSucursal(zonas);

  const cargando = servicios.cargando;
  const semanas = semanasDeEficiencia(hoy);
  const filas = matrizDeEficiencia(servicios.datos, pestana, hoy, zona);
  const opcionesZona = [
    { valor: TODAS, etiqueta: "Todas las regiones" },
    ...zonas.map((z) => ({ valor: z, etiqueta: z })),
  ];

  const columnas: ColumnDef<FilaDeEficiencia>[] = [
    {
      id: "region",
      header: "Región",
      accessorFn: (f) => f.etiqueta,
      cell: ({ row }) => (
        <span
          className={
            row.original.clave === CLAVE_FILA_GENERAL ? "font-semibold" : undefined
          }
        >
          {row.original.etiqueta}
        </span>
      ),
    },
    ...semanas.map((semana, i): ColumnDef<FilaDeEficiencia> => ({
      id: `semana-${i}`,
      header: formatFecha(semana),
      accessorFn: (f) => f.celdas[i].porcentaje ?? -1,
      cell: ({ row }) => {
        const celda = row.original.celdas[i];
        return celda.porcentaje === null ? (
          <span className="text-texto-secundario">—</span>
        ) : (
          <StatusChip
            tono={tonoDeCelda(celda.porcentaje, row.original.meta)}
            etiqueta={formatPorcentaje(celda.porcentaje, 0)}
          />
        );
      },
      meta: {
        etiquetaCsv: semana,
        valorCsv: (f) => f.celdas[i].porcentaje ?? "",
      },
    })),
    {
      id: "delta",
      header: "Δ semana",
      accessorFn: (f) => f.delta ?? Number.NEGATIVE_INFINITY,
      cell: ({ row }) => <Delta delta={row.original.delta} />,
      meta: { etiquetaCsv: "Delta semana", valorCsv: (f) => f.delta ?? "" },
    },
    {
      id: "meta",
      header: "Meta",
      accessorFn: (f) => f.meta ?? -1,
      cell: ({ row }) =>
        row.original.meta === null ? (
          <span className="text-texto-secundario">—</span>
        ) : (
          <span className="tabular-nums">{formatPorcentaje(row.original.meta, 0)}</span>
        ),
      meta: { valorCsv: (f) => f.meta ?? "" },
    },
  ];

  return (
    <div className="flex flex-col gap-4">
      <PageHeader titulo="Eficiencia semanal" descripcion={REGLA_DE_EFICIENCIA} />
      {servicios.error ? (
        <EstadoError
          error={servicios.error}
          onReintentar={() =>
            void clienteConsultas.invalidateQueries({ queryKey: [RAIZ_CONSULTAS] })
          }
        />
      ) : (
        <SectionCard sinPadding>
          <div className="px-4">
            <BarraFiltros>
              <PillsFiltro
                etiqueta="Línea de servicio"
                opciones={OPCIONES_PESTANA}
                valor={pestana}
                onChange={setPestana}
              />
            </BarraFiltros>
            <BarraFiltros
              onLimpiar={zona === undefined ? undefined : () => setZona(undefined)}
            >
              <div className="w-full py-1.5 sm:w-56">
                <ListaDesplegable
                  id="eficiencia-region"
                  etiqueta="Región"
                  opciones={opcionesZona}
                  valor={zona ?? TODAS}
                  onChange={(z) => setZona(z === TODAS ? undefined : z)}
                />
              </div>
            </BarraFiltros>
          </div>
          <DataTable
            columnas={columnas}
            datos={filas}
            cargando={cargando}
            idDeFila={(f) => f.clave}
            {...(puedeExportar
              ? { exportar: { nombreArchivo: nombreDeArchivoDeEficiencia(pestana, hoy) } }
              : {})}
            filtrosActivos={zona !== undefined}
            onLimpiarFiltros={() => setZona(undefined)}
            vacio={
              <EmptyState
                icono={CalendarRange}
                titulo="Sin servicios en esta línea"
                descripcion="La matriz se llena con las etapas programadas de los servicios de la línea."
              />
            }
            ocultarEnMovil={semanas
              .slice(0, semanas.length - SEMANAS_EN_MOVIL)
              .map((_, i) => `semana-${i}`)}
          />
        </SectionCard>
      )}
    </div>
  );
}
