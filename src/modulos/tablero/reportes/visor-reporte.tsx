"use client";

import { useMemo, useState } from "react";
import Link from "next/link";
import { useQueryClient } from "@tanstack/react-query";
import type { ColumnDef } from "@tanstack/react-table";
import { FileChartColumn } from "lucide-react";

import {
  DataTable,
  EmptyState,
  EstadoError,
  GraficaBarras,
  KpiCard,
  KpiRow,
  MoneyAmount,
  SectionCard,
  SegmentedControl,
} from "@/components/shared";
import { Button, buttonVariants } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Skeleton } from "@/components/ui/skeleton";
import { RAIZ_CONSULTAS } from "@/nucleo/datos/hooks";
import { redondearCentavos } from "@/nucleo/dinero";
import {
  formatFecha,
  formatMoneda,
  formatMonedaCompacta,
  formatNumero,
  formatPorcentaje,
} from "@/nucleo/formato";
import type { FechaISO } from "@/nucleo/tipos";

import { OPCIONES_PERIODO, periodoDeOpcion, type OpcionPeriodo } from "./calculos";
import type {
  ColumnaReporte,
  DefinicionReporte,
  FiltroReporte,
  FilaReporte,
  TipoValor,
} from "./tipos";
import { useDatosReporte } from "./use-datos-reporte";

const ALTO_GRAFICA = 280;
/** Alto de cada barra de una gráfica horizontal, para que los nombres no se encimen. */
const ALTO_POR_BARRA = 36;

type TipoNumerico = Exclude<TipoValor, "texto">;

const FORMATO_EJE: Readonly<Record<TipoNumerico, (n: number) => string>> = {
  moneda: formatMonedaCompacta,
  numero: formatNumero,
  porcentaje: (n) => formatPorcentaje(n, 0),
};

function formatoIndicador(valor: number, tipo: TipoNumerico): string {
  if (tipo === "moneda") return formatMoneda(valor);
  if (tipo === "porcentaje") return formatPorcentaje(valor);
  return formatNumero(valor);
}

/** Encabezado del CSV: las unidades van en el nombre de la columna. */
function etiquetaCsv(columna: ColumnaReporte): string {
  if (columna.tipo === "moneda") return `${columna.etiqueta} (MXN)`;
  if (columna.tipo === "porcentaje") return `${columna.etiqueta} (%)`;
  return columna.etiqueta;
}

function Celda({ valor, tipo }: { valor: FilaReporte[string]; tipo: TipoValor }) {
  if (valor === null) {
    return <span className="text-texto-terciario">—</span>;
  }
  if (typeof valor === "string") {
    return <span className="block truncate">{valor}</span>;
  }
  if (tipo === "moneda") {
    return <MoneyAmount valor={valor} />;
  }
  return (
    <span className="tabular-nums">
      {tipo === "porcentaje" ? formatPorcentaje(valor) : formatNumero(valor)}
    </span>
  );
}

function columnasDeTabla(columnas: readonly ColumnaReporte[]): ColumnDef<FilaReporte>[] {
  return columnas.map((columna, i) => ({
    id: columna.clave,
    header: columna.etiqueta,
    accessorFn: (fila) => fila[columna.clave],
    cell: ({ row }) =>
      i === 0 ? (
        <span className="font-medium text-texto">
          <Celda valor={row.original[columna.clave]} tipo={columna.tipo} />
        </span>
      ) : (
        <Celda valor={row.original[columna.clave]} tipo={columna.tipo} />
      ),
    meta: {
      alinear: columna.tipo === "texto" ? undefined : "derecha",
      etiquetaCsv: etiquetaCsv(columna),
      valorCsv: (fila) => {
        const valor = fila[columna.clave];
        if (valor === null) return "";
        return columna.tipo === "porcentaje" && typeof valor === "number"
          ? redondearCentavos(valor * 100)
          : valor;
      },
    },
  }));
}

/** Nombre del archivo: el reporte y su periodo (o el día de la foto). */
function nombreDeArchivo(
  reporte: DefinicionReporte,
  filtro: FiltroReporte,
  hoy: FechaISO,
): string {
  return reporte.usaPeriodo
    ? `${reporte.id}-${filtro.desde}-a-${filtro.hasta}`
    : `${reporte.id}-al-${hoy}`;
}

/**
 * Un reporte: periodo (si lo usa), indicadores, gráfica y tabla. Exporta a CSV
 * solo con el permiso de exportar; sin datos en el periodo muestra un vacío,
 * no una gráfica en blanco. Un reporte visible ya exige el permiso de su
 * pantalla de origen, así que el vacío siempre puede enlazar a ella.
 */
export function VisorReporte({
  reporte,
  puedeExportar,
  sucursalActivaId,
  hoy,
}: {
  reporte: DefinicionReporte;
  puedeExportar: boolean;
  sucursalActivaId: string | null;
  hoy: FechaISO;
}) {
  const clienteConsultas = useQueryClient();
  const [opcion, setOpcion] = useState<OpcionPeriodo>("mes");
  const [libre, setLibre] = useState<FiltroReporte>(() =>
    periodoDeOpcion("mes", hoy, { desde: hoy, hasta: hoy }),
  );
  const filtro = useMemo(() => periodoDeOpcion(opcion, hoy, libre), [opcion, hoy, libre]);
  const { datos, cargando, error } = useDatosReporte(reporte, sucursalActivaId, hoy);

  const resultado = useMemo(
    () => (datos ? reporte.calcular(datos, filtro) : undefined),
    [datos, reporte, filtro],
  );
  const columnas = useMemo(
    () => (resultado ? columnasDeTabla(resultado.tabla.columnas) : []),
    [resultado],
  );

  const grafica = resultado?.grafica;
  const sinDatos = resultado !== undefined && resultado.tabla.filas.length === 0;
  const altoGrafica =
    grafica?.horizontal === true
      ? Math.max(ALTO_GRAFICA / 2, grafica.datos.length * ALTO_POR_BARRA + 40)
      : ALTO_GRAFICA;

  function cambiarOpcion(nueva: OpcionPeriodo) {
    if (nueva === "libre") {
      setLibre(filtro);
    }
    setOpcion(nueva);
  }

  return (
    <div className="flex min-w-0 flex-col gap-6">
      <header className="flex flex-col gap-3">
        <div className="flex flex-col gap-0.5">
          <h2 className="text-base font-semibold tracking-[-0.01em] text-texto">
            {reporte.titulo}
          </h2>
          <p className="text-sm text-texto-secundario">{reporte.descripcion}</p>
        </div>
        {reporte.usaPeriodo ? (
          <div className="flex flex-wrap items-center gap-3">
            <SegmentedControl<OpcionPeriodo>
              etiqueta="Periodo del reporte"
              opciones={OPCIONES_PERIODO}
              valor={opcion}
              onChange={cambiarOpcion}
            />
            {opcion === "libre" ? (
              <div className="flex items-center gap-2">
                <Label
                  htmlFor="reporte-desde"
                  className="text-xs font-normal text-texto-secundario"
                >
                  Del
                </Label>
                <Input
                  id="reporte-desde"
                  type="date"
                  className="w-40"
                  value={libre.desde}
                  max={libre.hasta}
                  onChange={(evento) =>
                    evento.target.value &&
                    setLibre((actual) => ({ ...actual, desde: evento.target.value }))
                  }
                />
                <Label
                  htmlFor="reporte-hasta"
                  className="text-xs font-normal text-texto-secundario"
                >
                  al
                </Label>
                <Input
                  id="reporte-hasta"
                  type="date"
                  className="w-40"
                  value={libre.hasta}
                  min={libre.desde}
                  onChange={(evento) =>
                    evento.target.value &&
                    setLibre((actual) => ({ ...actual, hasta: evento.target.value }))
                  }
                />
              </div>
            ) : (
              <span className="text-xs text-texto-secundario tabular-nums">
                {formatFecha(filtro.desde)} al {formatFecha(filtro.hasta)}
              </span>
            )}
          </div>
        ) : (
          <p className="text-xs text-texto-secundario">Cifras al {formatFecha(hoy)}.</p>
        )}
      </header>

      {error ? (
        <div className="rounded-lg border border-borde bg-superficie">
          <EstadoError
            error={error}
            onReintentar={() =>
              void clienteConsultas.invalidateQueries({ queryKey: [RAIZ_CONSULTAS] })
            }
          />
        </div>
      ) : (
        <>
          <KpiRow>
            {resultado
              ? resultado.indicadores.map((indicador) => (
                  <KpiCard
                    key={indicador.etiqueta}
                    etiqueta={indicador.etiqueta}
                    valor={formatoIndicador(indicador.valor, indicador.tipo)}
                  />
                ))
              : [0, 1, 2].map((i) => <KpiCard key={i} etiqueta="" valor="" cargando />)}
          </KpiRow>

          {sinDatos ? (
            <div className="rounded-lg border border-borde bg-superficie">
              <EmptyState
                icono={FileChartColumn}
                titulo={
                  reporte.usaPeriodo
                    ? "Sin datos en este periodo"
                    : "Todavía no hay datos para este reporte"
                }
                descripcion={
                  reporte.usaPeriodo
                    ? "Prueba con un periodo más amplio."
                    : `Las cifras aparecerán conforme se registren en ${reporte.origen.pantalla}.`
                }
                accion={
                  reporte.usaPeriodo && opcion !== "anio" ? (
                    <Button variant="outline" onClick={() => setOpcion("anio")}>
                      Ver el año completo
                    </Button>
                  ) : (
                    <Link
                      href={reporte.origen.ruta}
                      className={buttonVariants({ variant: "outline" })}
                    >
                      Ir a {reporte.origen.pantalla}
                    </Link>
                  )
                }
              />
            </div>
          ) : (
            <>
              <SectionCard>
                {cargando || !grafica ? (
                  <Skeleton className="w-full" style={{ height: ALTO_GRAFICA }} />
                ) : (
                  <GraficaBarras
                    datos={grafica.datos}
                    claveX={grafica.claveX}
                    series={grafica.series}
                    formatoValor={FORMATO_EJE[grafica.formato]}
                    horizontal={grafica.horizontal}
                    etiqueta={`Gráfica de ${reporte.titulo.toLowerCase()}`}
                    alto={altoGrafica}
                  />
                )}
              </SectionCard>
              <DataTable
                columnas={columnas}
                datos={resultado?.tabla.filas ?? []}
                cargando={cargando || !resultado}
                tamanoPagina={20}
                busqueda={{ marcador: "Buscar en el reporte" }}
                exportar={
                  puedeExportar
                    ? { nombreArchivo: nombreDeArchivo(reporte, filtro, hoy) }
                    : undefined
                }
              />
            </>
          )}
        </>
      )}
    </div>
  );
}
