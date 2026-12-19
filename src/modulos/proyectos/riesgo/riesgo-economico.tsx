"use client";

import { useState } from "react";
import { useQueryClient } from "@tanstack/react-query";
import type { ColumnDef } from "@tanstack/react-table";
import { ShieldCheck } from "lucide-react";

import {
  DataTable,
  EmptyState,
  EstadoError,
  GraficaBarras,
  KpiCard,
  KpiRow,
  ListaDesplegable,
  MoneyAmount,
  PageHeader,
  SectionCard,
  SegmentedControl,
} from "@/components/shared";
import {
  ESTATUS_EN_TALLER,
  filasDeTaller,
  repoActivos,
  repoIngresos,
  repoOrdenes,
  repoSedes,
  repoTiposDeEquipo,
} from "@/modulos/mantenimiento";
import { RAIZ_CONSULTAS, useLista } from "@/nucleo/datos/hooks";
import { hoy as hoyReal } from "@/nucleo/fechas";
import {
  formatCantidad,
  formatMoneda,
  formatMonedaCompacta,
  formatNumero,
  formatPorcentaje,
} from "@/nucleo/formato";
import { useModuloActivo } from "@/nucleo/modulos/configuracion";
import { useZonaPorSucursal } from "@/nucleo/sesion/use-por-sucursal";

import { EnlacesAccesibles } from "../comun/piezas";
import { repoServicios } from "../servicios/datos/repositorio";
import { rutaDeExpediente } from "../servicios/dominio/expedientes";
import { estaCerrado, zonasDe } from "../servicios/dominio/servicios";
import {
  DIAS_EQUIVALENTES,
  ETIQUETA_ESTATUS_DE_RIESGO,
  PARTIDAS_EN_GRAFICA,
  equiposEnRiesgo,
  resumenDeRiesgo,
  riesgoPorServicio,
  type BarraDeRiesgo,
  type RiesgoDeServicio,
} from "./dominio/riesgo";

type Alcance = "DETENIDO" | "CON_DISPONIBLE";

const OPCIONES_ALCANCE: readonly { valor: Alcance; etiqueta: string }[] = [
  { valor: "DETENIDO", etiqueta: "Solo detenido" },
  { valor: "CON_DISPONIBLE", etiqueta: "Incluir disponible sin rentar" },
];

/** Valor de «todas las regiones» en la lista. */
const TODAS = "TODAS";

const SERIE_RIESGO = [
  { clave: "monto", etiqueta: "Riesgo diario", tono: "serie1" },
] as const;

/** Lo que muestra la gráfica por partida, con su cifra de `PARTIDAS_EN_GRAFICA`. */
const PARTIDAS_MAS_ALTAS = formatCantidad(
  PARTIDAS_EN_GRAFICA,
  "partida más alta",
  "partidas más altas",
);

function datosDeBarras(barras: readonly BarraDeRiesgo[]) {
  return barras.map((barra) => ({ clave: barra.clave, monto: barra.monto }));
}

/**
 * Riesgo económico del equipo detenido (captura p08-1, decisión 6 del
 * sub-plan 16): la renta diaria que deja de cobrarse por los equipos en
 * taller, por estatus, región y partida, y su reparto por servicio. Con la
 * región de un taller, el riesgo diario coincide con el de Talleres.
 */
export function PantallaRiesgoEconomico() {
  const clienteConsultas = useQueryClient();
  const conMantenimiento = useModuloActivo("mantenimiento");
  const activos = useLista(repoActivos);
  const ingresos = useLista(repoIngresos);
  const ordenes = useLista(repoOrdenes);
  const tipos = useLista(repoTiposDeEquipo);
  const sedes = useLista(repoSedes);
  const servicios = useLista(repoServicios);
  const hoy = hoyReal();
  const zonas = zonasDe(sedes.datos);
  const [zona, setZona] = useZonaPorSucursal(zonas);
  const [alcance, setAlcance] = useState<Alcance>("DETENIDO");

  const listas = [activos, ingresos, ordenes, tipos, sedes, servicios];
  const cargando = listas.some((l) => l.cargando);
  const error = listas.find((l) => l.error !== null)?.error ?? null;

  const vigentes = servicios.datos.filter((s) => !estaCerrado(s));
  const equipos = cargando
    ? []
    : equiposEnRiesgo({
        filas: filasDeTaller(activos.datos, ingresos.datos, ordenes.datos, hoy),
        activos: activos.datos,
        tipos: tipos.datos,
        servicios: vigentes,
        incluirDisponible: alcance === "CON_DISPONIBLE",
        zona,
      });
  const resumen = resumenDeRiesgo(equipos);
  const porServicio = riesgoPorServicio(equipos, vigentes);
  const servicioDe = new Map(servicios.datos.map((s) => [s.id, s]));
  const opcionesZona = [
    { valor: TODAS, etiqueta: "Todas las regiones" },
    ...zonas.map((z) => ({ valor: z, etiqueta: z })),
  ];

  const columnasServicio: ColumnDef<RiesgoDeServicio>[] = [
    {
      id: "servicio",
      header: "Servicio",
      accessorFn: (f) =>
        f.servicioId ? (servicioDe.get(f.servicioId)?.folio ?? f.servicioId) : "",
      cell: ({ row }) => {
        const { servicioId } = row.original;
        const servicio = servicioId ? servicioDe.get(servicioId) : undefined;
        if (!servicio) {
          return <span className="text-texto-secundario">Sin servicio ligado</span>;
        }
        return (
          <span className="flex min-w-0 flex-col">
            <span className="truncate font-medium text-texto">{servicio.nombre}</span>
            <EnlacesAccesibles
              enlaces={[
                {
                  clave: servicio.id,
                  etiqueta: `Expediente ${servicio.folio}`,
                  ruta: rutaDeExpediente(servicio.id),
                },
              ]}
              sinEnlaces={
                <span className="text-xs text-texto-secundario tabular-nums">
                  {servicio.folio}
                </span>
              }
            />
          </span>
        );
      },
    },
    {
      id: "equipos",
      header: "Equipos",
      accessorFn: (f) => f.equipos,
      cell: ({ row }) => (
        <span className="tabular-nums">{formatNumero(row.original.equipos)}</span>
      ),
    },
    {
      id: "diario",
      header: "Riesgo diario",
      accessorFn: (f) => f.diario,
      cell: ({ row }) => <MoneyAmount valor={row.original.diario} />,
    },
    {
      id: "treinta",
      header: `${DIAS_EQUIVALENTES} días`,
      accessorFn: (f) => f.treintaDias,
      cell: ({ row }) => <MoneyAmount valor={row.original.treintaDias} />,
    },
  ];

  const columnasPartida: ColumnDef<BarraDeRiesgo>[] = [
    { id: "partida", header: "Partida", accessorFn: (b) => b.clave },
    {
      id: "equipos",
      header: "Equipos",
      accessorFn: (b) => b.equipos,
      cell: ({ row }) => (
        <span className="tabular-nums">{formatNumero(row.original.equipos)}</span>
      ),
    },
    {
      id: "monto",
      header: "Riesgo diario",
      accessorFn: (b) => b.monto,
      cell: ({ row }) => <MoneyAmount valor={row.original.monto} />,
    },
    {
      id: "participacion",
      header: "% del total",
      accessorFn: (b) => b.participacion,
      cell: ({ row }) => (
        <span className="tabular-nums">
          {formatPorcentaje(row.original.participacion)}
        </span>
      ),
    },
  ];

  const sinRiesgo = !cargando && equipos.length === 0;

  return (
    <div className="flex flex-col gap-4">
      <PageHeader
        titulo="Riesgo económico"
        descripcion="Renta diaria que deja de cobrarse por el equipo detenido en taller."
      />
      {conMantenimiento ? null : (
        <p className="text-sm text-texto-secundario">
          Mantenimiento no está en el paquete: el riesgo se calcula con los equipos y
          talleres registrados, aunque sus pantallas no estén a la vista.
        </p>
      )}
      {error ? (
        <EstadoError
          error={error}
          onReintentar={() =>
            void clienteConsultas.invalidateQueries({ queryKey: [RAIZ_CONSULTAS] })
          }
        />
      ) : (
        <>
          <div className="flex flex-wrap items-end gap-3">
            <div className="w-full sm:w-56">
              <ListaDesplegable
                id="riesgo-region"
                etiqueta="Región"
                opciones={opcionesZona}
                valor={zona ?? TODAS}
                onChange={(z) => setZona(z === TODAS ? undefined : z)}
              />
            </div>
            <div className="max-w-full overflow-x-auto">
              <SegmentedControl
                etiqueta="Alcance del riesgo"
                opciones={OPCIONES_ALCANCE}
                valor={alcance}
                onChange={setAlcance}
              />
            </div>
          </div>
          <KpiRow>
            <KpiCard
              etiqueta="Riesgo diario"
              valor={formatMoneda(resumen.diario)}
              subtexto={formatCantidad(
                resumen.detenidos,
                "equipo detenido",
                "equipos detenidos",
              )}
              tono={resumen.diario > 0 ? "peligro" : "neutro"}
              cargando={cargando}
            />
            <KpiCard
              etiqueta={`Equivalente a ${DIAS_EQUIVALENTES} días`}
              valor={formatMoneda(resumen.treintaDias)}
              cargando={cargando}
            />
            {ESTATUS_EN_TALLER.map((estatus) => (
              <KpiCard
                key={estatus}
                etiqueta={ETIQUETA_ESTATUS_DE_RIESGO[estatus]}
                valor={formatMoneda(resumen.porEstatus[estatus])}
                cargando={cargando}
              />
            ))}
            {alcance === "CON_DISPONIBLE" ? (
              <KpiCard
                etiqueta={ETIQUETA_ESTATUS_DE_RIESGO.DISPONIBLE}
                valor={formatMoneda(resumen.disponibleSinRentar)}
                subtexto="No suma al riesgo diario"
                cargando={cargando}
              />
            ) : null}
          </KpiRow>
          {sinRiesgo ? (
            <SectionCard>
              <EmptyState
                icono={ShieldCheck}
                titulo="Sin equipo detenido: no hay riesgo diario"
                descripcion={
                  zona === undefined
                    ? "Ningún equipo completo está en un taller."
                    : `Ningún equipo completo de ${zona} está en un taller.`
                }
              />
            </SectionCard>
          ) : (
            <>
              <div className="grid min-w-0 gap-4 lg:grid-cols-2">
                <SectionCard
                  titulo="Por región"
                  extra={
                    <span className="text-xs text-texto-secundario tabular-nums">
                      Total {formatMoneda(resumen.total)}
                    </span>
                  }
                >
                  <GraficaBarras
                    horizontal
                    datos={datosDeBarras(resumen.porZona)}
                    claveX="clave"
                    series={SERIE_RIESGO}
                    formatoValor={formatMonedaCompacta}
                    etiqueta={`Riesgo diario por región; suma ${formatMoneda(resumen.total)}`}
                    alto={Math.max(160, resumen.porZona.length * 44)}
                  />
                </SectionCard>
                <SectionCard
                  titulo={`Por partida · ${PARTIDAS_MAS_ALTAS}`}
                  extra={
                    <span className="text-xs text-texto-secundario tabular-nums">
                      Total {formatMoneda(resumen.total)}
                    </span>
                  }
                >
                  <GraficaBarras
                    horizontal
                    datos={datosDeBarras(resumen.masAltas)}
                    claveX="clave"
                    series={SERIE_RIESGO}
                    formatoValor={formatMonedaCompacta}
                    etiqueta={`Riesgo diario por partida: ${PARTIDAS_MAS_ALTAS}`}
                    alto={Math.max(160, resumen.masAltas.length * 36)}
                  />
                </SectionCard>
              </div>
              <SectionCard titulo="Detalle por servicio" sinPadding>
                <DataTable
                  columnas={columnasServicio}
                  datos={porServicio}
                  cargando={cargando}
                  tamanoPagina={10}
                  idDeFila={(f) => f.servicioId ?? "sin-servicio"}
                  vacio={
                    <EmptyState
                      icono={ShieldCheck}
                      titulo="Sin equipo detenido en la región"
                      descripcion="Lo disponible sin rentar no se reparte por servicio."
                    />
                  }
                />
              </SectionCard>
              <SectionCard titulo="Todas las partidas" sinPadding>
                <DataTable
                  columnas={columnasPartida}
                  datos={resumen.porPartida}
                  cargando={cargando}
                  tamanoPagina={10}
                  idDeFila={(b) => b.clave}
                />
              </SectionCard>
            </>
          )}
        </>
      )}
    </div>
  );
}
