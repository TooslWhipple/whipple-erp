"use client";

import { useMemo, useState } from "react";
import { useQueryClient } from "@tanstack/react-query";
import type { ColumnDef } from "@tanstack/react-table";
import { BarChart3, Megaphone, Plus } from "lucide-react";

import {
  DataTable,
  EmptyState,
  EstadoError,
  GraficaBarras,
  KpiCard,
  KpiRow,
  MoneyAmount,
  MotivoDeshabilitado,
  PageHeader,
  SectionCard,
  SoloConPermiso,
  StatusChip,
} from "@/components/shared";
import { Button } from "@/components/ui/button";
import { RAIZ_CONSULTAS, useLista } from "@/nucleo/datos/hooks";
import { sumar } from "@/nucleo/dinero";
import { hoy } from "@/nucleo/fechas";
import {
  formatFecha,
  formatMoneda,
  formatMonedaCompacta,
  formatNumero,
} from "@/nucleo/formato";
import { useSesion } from "@/nucleo/sesion/use-sesion";

import { repoCotizaciones } from "../../comercializacion/datos/repositorios";
import { repoContratos } from "../../datos/repositorios";
import { ETIQUETA_ORIGEN_DE_PROSPECTO, campanaVigente } from "../dominio/campanas";
import type { Campana } from "../dominio/tipos";
import { repoCampanas } from "../datos/repositorios";
import {
  filasDeCampanas,
  hayGanados,
  textoDeConversion,
  textoDeCosto,
  type FilaDeCampana,
} from "./agregados";
import { DialogoCampana } from "./dialogo-campana";

const PERMISO_EDITAR = "inmuebles.campanas.editar";
const MOTIVO_SIN_SUCURSAL = "Elige una sucursal";

/**
 * Campañas y origen de prospectos (sub-plan 12, decisión 15): cada campaña con
 * sus prospectos, ganados, contratos, conversión, renta cerrada y costos, y la
 * renta cerrada por campaña.
 */
export function PantallaCampanas() {
  const clienteConsultas = useQueryClient();
  const { sucursalActivaId } = useSesion();
  const campanas = useLista(repoCampanas);
  const cotizaciones = useLista(repoCotizaciones);
  const contratos = useLista(repoContratos);
  const consultas = [campanas, cotizaciones, contratos];
  const cargando = consultas.some((consulta) => consulta.cargando);
  const error = consultas.find((consulta) => consulta.error !== null)?.error ?? null;
  const fechaHoy = hoy();

  const [dialogo, setDialogo] = useState<{ campana: Campana | undefined } | undefined>(
    undefined,
  );

  const filas = useMemo(
    () => filasDeCampanas(campanas.datos, cotizaciones.datos, contratos.datos),
    [campanas.datos, cotizaciones.datos, contratos.datos],
  );
  const vigentes = campanas.datos.filter((campana) => campanaVigente(campana, fechaHoy));
  const prospectos = filas.reduce((suma, fila) => suma + fila.indicadores.prospectos, 0);
  const contratosCerrados = filas.reduce(
    (suma, fila) => suma + fila.indicadores.contratos,
    0,
  );
  const inversion = sumar(filas.map((fila) => fila.indicadores.inversion));

  const columnas: ColumnDef<FilaDeCampana>[] = [
    {
      id: "campana",
      header: "Campaña",
      accessorFn: (f) => f.campana.nombre,
      cell: ({ row }) => (
        <span className="flex min-w-0 flex-col">
          <span className="truncate">{row.original.campana.nombre}</span>
          <span className="truncate text-xs text-texto-secundario">
            {ETIQUETA_ORIGEN_DE_PROSPECTO[row.original.campana.canal]}
          </span>
        </span>
      ),
    },
    {
      id: "prospectos",
      header: "Prospectos",
      accessorFn: (f) => f.indicadores.prospectos,
      cell: ({ row }) => (
        <span className="tabular-nums">
          {formatNumero(row.original.indicadores.prospectos)}
        </span>
      ),
    },
    {
      id: "contratos",
      header: "Contratos",
      accessorFn: (f) => f.indicadores.contratos,
      cell: ({ row }) => (
        <span className="tabular-nums">
          {formatNumero(row.original.indicadores.contratos)}
        </span>
      ),
    },
    {
      id: "renta",
      header: "Renta cerrada",
      accessorFn: (f) => f.indicadores.rentaCerrada,
      cell: ({ row }) => <MoneyAmount valor={row.original.indicadores.rentaCerrada} />,
    },
    {
      id: "ganados",
      header: "Ganados",
      accessorFn: (f) => f.indicadores.ganados,
      cell: ({ row }) => (
        <span className="tabular-nums">
          {formatNumero(row.original.indicadores.ganados)}
        </span>
      ),
    },
    {
      id: "conversion",
      header: "Conversión",
      accessorFn: (f) => f.indicadores.conversion ?? -1,
      cell: ({ row }) => (
        <span className="tabular-nums">
          {textoDeConversion(row.original.indicadores.conversion)}
        </span>
      ),
    },
    {
      id: "costo-prospecto",
      header: "Costo por prospecto",
      accessorFn: (f) => f.indicadores.costoPorProspecto ?? -1,
      cell: ({ row }) => (
        <span className="tabular-nums">
          {textoDeCosto(row.original.indicadores.costoPorProspecto)}
        </span>
      ),
    },
    {
      id: "costo-contrato",
      header: "Costo por contrato",
      accessorFn: (f) => f.indicadores.costoPorContrato ?? -1,
      cell: ({ row }) => (
        <span className="tabular-nums">
          {textoDeCosto(row.original.indicadores.costoPorContrato)}
        </span>
      ),
    },
    {
      id: "vigencia",
      header: "Vigencia",
      accessorFn: (f) => f.campana.inicio,
      cell: ({ row }) => {
        const { campana } = row.original;
        return (
          <span className="flex flex-col gap-1">
            <StatusChip
              tono={campanaVigente(campana, fechaHoy) ? "verde" : "neutro"}
              etiqueta={
                campanaVigente(campana, fechaHoy) ? "Vigente" : "Fuera de vigencia"
              }
            />
            <span className="text-xs whitespace-nowrap text-texto-secundario tabular-nums">
              {formatFecha(campana.inicio)} a{" "}
              {campana.fin ? formatFecha(campana.fin) : "sin fin"}
            </span>
          </span>
        );
      },
    },
    {
      id: "acciones",
      header: () => <span className="sr-only">Acciones</span>,
      enableSorting: false,
      cell: ({ row }) => (
        <SoloConPermiso permiso={PERMISO_EDITAR}>
          <Button
            size="sm"
            variant="ghost"
            onClick={() => setDialogo({ campana: row.original.campana })}
          >
            Editar
          </Button>
        </SoloConPermiso>
      ),
    },
  ];

  const sinCampanas = !cargando && campanas.datos.length === 0;
  const botonNueva = (
    <SoloConPermiso permiso={PERMISO_EDITAR}>
      <div className="flex flex-col items-end gap-1">
        <Button
          disabled={sucursalActivaId === null}
          aria-describedby={
            sucursalActivaId === null ? "motivo-nueva-campana" : undefined
          }
          onClick={() => setDialogo({ campana: undefined })}
        >
          <Plus aria-hidden />
          Nueva campaña
        </Button>
        {sucursalActivaId === null ? (
          <MotivoDeshabilitado id="motivo-nueva-campana" motivo={MOTIVO_SIN_SUCURSAL} />
        ) : null}
      </div>
    </SoloConPermiso>
  );

  return (
    <>
      <PageHeader
        titulo="Campañas"
        conteo={cargando ? undefined : campanas.datos.length}
        descripcion="De dónde llegan los prospectos de renta y cuánto cuesta cada contrato."
        acciones={botonNueva}
      />
      {error ? (
        <EstadoError
          error={error}
          onReintentar={() =>
            void clienteConsultas.invalidateQueries({ queryKey: [RAIZ_CONSULTAS] })
          }
        />
      ) : sinCampanas ? (
        <EmptyState
          icono={Megaphone}
          titulo="Sin campañas"
          descripcion="Da de alta una campaña para ligarle los prospectos de sus cotizaciones."
          accion={botonNueva}
        />
      ) : (
        <div className="flex flex-col gap-4">
          <KpiRow>
            <KpiCard
              etiqueta="Campañas vigentes"
              valor={formatNumero(vigentes.length)}
              cargando={cargando}
            />
            <KpiCard
              etiqueta="Prospectos"
              valor={formatNumero(prospectos)}
              cargando={cargando}
            />
            <KpiCard
              etiqueta="Contratos"
              valor={formatNumero(contratosCerrados)}
              cargando={cargando}
            />
            <KpiCard
              etiqueta="Inversión"
              valor={formatMoneda(inversion)}
              cargando={cargando}
            />
          </KpiRow>
          <SectionCard titulo="Renta cerrada por campaña">
            {cargando ? (
              <p className="text-sm text-texto-secundario">Cargando…</p>
            ) : hayGanados(filas) ? (
              <GraficaBarras
                datos={filas
                  .filter((fila) => fila.indicadores.rentaCerrada > 0)
                  .map((fila) => ({
                    campana: fila.campana.nombre,
                    renta: fila.indicadores.rentaCerrada,
                  }))}
                claveX="campana"
                series={[
                  { clave: "renta", etiqueta: "Renta mensual cerrada", tono: "serie1" },
                ]}
                formatoValor={formatMonedaCompacta}
                etiqueta="Renta mensual cerrada por campaña"
                alto={240}
              />
            ) : (
              <EmptyState
                icono={BarChart3}
                titulo="Aún no hay contratos de campañas"
                descripcion="La gráfica se llena al firmar un contrato que nace de una cotización a un prospecto con campaña."
              />
            )}
          </SectionCard>
          <SectionCard titulo="Indicadores por campaña" sinPadding>
            <DataTable
              columnas={columnas}
              datos={filas}
              cargando={cargando}
              idDeFila={(f) => f.campana.id}
              exportar={{ nombreArchivo: `campanas-${fechaHoy}` }}
              ocultarEnMovil={[
                "ganados",
                "conversion",
                "costo-prospecto",
                "costo-contrato",
                "vigencia",
              ]}
            />
          </SectionCard>
        </div>
      )}
      <DialogoCampana
        abierto={dialogo !== undefined}
        onAbiertoChange={(abierto) => {
          if (!abierto) setDialogo(undefined);
        }}
        campana={dialogo?.campana}
      />
    </>
  );
}
