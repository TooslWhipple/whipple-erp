"use client";

import { useMemo, useState } from "react";
import Link from "next/link";
import { useQueryClient } from "@tanstack/react-query";
import type { ColumnDef } from "@tanstack/react-table";
import { Building2, Wrench } from "lucide-react";

import {
  CampoFormulario,
  DataTable,
  EmptyState,
  EstadoError,
  GraficaBarras,
  GraficaDona,
  KpiCard,
  KpiRow,
  PageHeader,
  SectionCard,
  SelectorBuscable,
  SoloConPermiso,
  StatusChip,
  type SerieGrafica,
  type TonoSerie,
} from "@/components/shared";
import { repoProveedores } from "@/modulos/catalogos";
import { repoCuentasPorCobrar } from "@/modulos/finanzas";
import {
  ETIQUETA_ESTADO_ORDEN,
  TONO_ESTADO_ORDEN,
  estadoVisible,
  repoCentros,
  repoOrdenes,
  repoSedes,
  rutaDeOrden,
} from "@/modulos/mantenimiento";
import { RAIZ_CONSULTAS, useLista } from "@/nucleo/datos/hooks";
import { ahora as ahoraReal, hoy } from "@/nucleo/fechas";
import { useSolucionActiva } from "@/nucleo/modulos/configuracion";
import { solucionDe } from "@/nucleo/modulos/soluciones";
import {
  formatCantidad,
  formatFecha,
  formatMoneda,
  formatNumero,
  formatPorcentaje,
} from "@/nucleo/formato";

import { repoContratos, repoLocales, repoPlazas } from "../../datos/repositorios";
import { indicadoresDeCasos } from "../dominio/casos";
import { repoCasosDeServicio } from "../datos/repositorios";
import {
  ETIQUETA_SEGMENTO,
  SEGMENTOS_DE_ESTATUS,
  plazaPorOmision,
  rentasPendientesDePlaza,
  segmentosDeEstatus,
  ultimosMantenimientos,
  usoDeLaPlaza,
  type FilaDeMantenimiento,
  type SegmentoDeEstatus,
} from "./agregados";

const TONO_SEGMENTO: Readonly<Record<SegmentoDeEstatus, TonoSerie>> = {
  VACANTE: "serie6",
  NEGOCIACION: "serie3",
  FIRMA: "serie4",
  FIRMADO: "serie1",
  PREVENTA: "serie5",
};

/** Las órdenes de mantenimiento de la plaza; solo se pintan con la solución prendida. */
function UltimosMantenimientos({
  filas,
  cargando,
  hoyLocal,
}: {
  filas: FilaDeMantenimiento[];
  cargando: boolean;
  hoyLocal: string;
}) {
  const columnas: ColumnDef<FilaDeMantenimiento>[] = [
    {
      id: "estatus",
      header: "Estatus",
      accessorFn: (f) => ETIQUETA_ESTADO_ORDEN[estadoVisible(f.orden, hoyLocal)],
      cell: ({ row }) => {
        const estado = estadoVisible(row.original.orden, hoyLocal);
        return (
          <StatusChip
            tono={TONO_ESTADO_ORDEN[estado]}
            etiqueta={ETIQUETA_ESTADO_ORDEN[estado]}
          />
        );
      },
    },
    {
      id: "titulo",
      header: "Título",
      accessorFn: (f) => f.orden.titulo,
      cell: ({ row }) => {
        const { orden } = row.original;
        return (
          <span className="flex min-w-0 flex-col">
            <span className="truncate">{orden.titulo}</span>
            <SoloConPermiso
              permiso="mantenimiento.ordenes.ver"
              alterno={
                <span className="font-mono text-xs text-texto-secundario">
                  {orden.folio}
                </span>
              }
            >
              <Link
                href={rutaDeOrden(orden.id)}
                className="font-mono text-xs text-marca underline-offset-4 hover:underline"
              >
                {orden.folio}
              </Link>
            </SoloConPermiso>
          </span>
        );
      },
    },
    {
      id: "responsable",
      header: "Responsable",
      accessorFn: (f) => f.responsable,
    },
    {
      id: "inicio",
      header: "Fecha inicio",
      accessorFn: (f) => f.orden.fechaInicio ?? "",
      cell: ({ row }) => (
        <span className="tabular-nums">
          {row.original.orden.fechaInicio
            ? formatFecha(row.original.orden.fechaInicio)
            : "—"}
        </span>
      ),
    },
    {
      id: "fin",
      header: "Fecha fin",
      accessorFn: (f) => f.orden.fechaFin ?? "",
      cell: ({ row }) => (
        <span className="tabular-nums">
          {row.original.orden.fechaFin ? formatFecha(row.original.orden.fechaFin) : "—"}
        </span>
      ),
    },
  ];
  return (
    <DataTable
      columnas={columnas}
      datos={filas}
      cargando={cargando}
      tamanoPagina={8}
      idDeFila={(f) => f.orden.id}
      ocultarEnMovil={["fin"]}
      vacio={
        <EmptyState
          icono={Wrench}
          titulo="Sin mantenimientos en esta plaza"
          descripcion="Aparecen al escalar a mantenimiento un caso de Servicio a clientes."
        />
      }
    />
  );
}

/**
 * Tablero de plaza (sub-plan 12, decisión 16; captura p32-3): el uso de la
 * plaza, la barra de estatus de sus locales, sus rentas pendientes, sus casos
 * abiertos y sus últimos mantenimientos.
 */
export function PantallaTableroDePlaza() {
  const clienteConsultas = useQueryClient();
  const conRentas = useSolucionActiva("cobranza-de-rentas");
  const conMantenimiento = useSolucionActiva("mantenimiento-de-equipo");
  const fechaHoy = hoy();
  const ahora = ahoraReal();

  const plazas = useLista(repoPlazas);
  const locales = useLista(repoLocales);
  const contratos = useLista(repoContratos);
  const cuentas = useLista(repoCuentasPorCobrar);
  const casos = useLista(repoCasosDeServicio);
  const ordenes = useLista(repoOrdenes);
  const centros = useLista(repoCentros);
  const proveedores = useLista(repoProveedores);
  const sedes = useLista(repoSedes);
  const consultas = [
    plazas,
    locales,
    contratos,
    cuentas,
    casos,
    ordenes,
    centros,
    proveedores,
    sedes,
  ];
  const cargando = consultas.some((consulta) => consulta.cargando);
  const error = consultas.find((consulta) => consulta.error !== null)?.error ?? null;

  const [elegidaId, setElegidaId] = useState<string | undefined>(undefined);
  const plaza = plazas.cargando
    ? undefined
    : (plazas.datos.find((p) => p.id === elegidaId) ?? plazaPorOmision(plazas.datos));

  const nombreDeProveedor = useMemo(
    () => new Map(proveedores.datos.map((p) => [p.id, p.nombre])),
    [proveedores.datos],
  );
  const nombreDeSede = useMemo(
    () => new Map(sedes.datos.map((s) => [s.id, s.nombre])),
    [sedes.datos],
  );

  const localesDePlaza = locales.datos.filter((local) => local.plazaId === plaza?.id);
  const uso = usoDeLaPlaza(localesDePlaza);
  const segmentos = segmentosDeEstatus(localesDePlaza, contratos.datos);
  const conSegmento = SEGMENTOS_DE_ESTATUS.filter(
    (segmento) => segmento !== "PREVENTA" || segmentos.PREVENTA > 0,
  );
  const series: SerieGrafica[] = conSegmento.map((segmento) => ({
    clave: segmento,
    etiqueta: ETIQUETA_SEGMENTO[segmento],
    tono: TONO_SEGMENTO[segmento],
  }));
  const pendientes = plaza
    ? rentasPendientesDePlaza(cuentas.datos, contratos.datos, locales.datos, plaza.id)
    : { cuentas: 0, saldo: 0 };
  const casosAbiertos = indicadoresDeCasos(
    casos.datos.filter((caso) => caso.plazaId === plaza?.id),
    ahora,
  ).abiertos;
  const mantenimientos = plaza
    ? ultimosMantenimientos(
        ordenes.datos,
        centros.datos,
        plaza.id,
        nombreDeProveedor,
        nombreDeSede,
      )
    : [];

  const sinPlazas = !plazas.cargando && plazas.datos.length === 0;

  return (
    <>
      <PageHeader
        titulo="Tablero de plaza"
        descripcion="Uso, estatus de los locales, rentas por cobrar, casos y mantenimientos de una plaza."
      />
      {error ? (
        <EstadoError
          error={error}
          onReintentar={() =>
            void clienteConsultas.invalidateQueries({ queryKey: [RAIZ_CONSULTAS] })
          }
        />
      ) : sinPlazas ? (
        <EmptyState
          icono={Building2}
          titulo="Sin plazas en esta sucursal"
          descripcion="Da de alta una plaza en Plazas y locales para ver su tablero."
        />
      ) : (
        <div className="flex flex-col gap-4">
          <div className="w-full max-w-sm min-w-0">
            <CampoFormulario etiqueta="Plaza" htmlFor="tablero-plaza">
              <SelectorBuscable
                id="tablero-plaza"
                opciones={plazas.datos.map((p) => ({
                  valor: p.id,
                  etiqueta: p.nombre,
                  descripcion: p.ciudad,
                }))}
                valor={plaza?.id}
                onChange={setElegidaId}
                marcador={plazas.cargando ? "Cargando plazas…" : "Elige una plaza"}
                disabled={plazas.cargando}
              />
            </CampoFormulario>
          </div>
          <KpiRow>
            <KpiCard
              etiqueta="Uso de la plaza"
              valor={formatPorcentaje(uso.fraccion, 0)}
              subtexto={`${formatNumero(uso.firmados)} de ${formatCantidad(uso.total, "local", "locales")}`}
              cargando={cargando}
            />
            {conRentas ? (
              <KpiCard
                etiqueta="Rentas pendientes"
                valor={formatMoneda(pendientes.saldo)}
                subtexto={formatCantidad(
                  pendientes.cuentas,
                  "cuenta con saldo",
                  "cuentas con saldo",
                )}
                tono={pendientes.cuentas > 0 ? "alerta" : "neutro"}
                cargando={cargando}
              />
            ) : null}
            <KpiCard
              etiqueta="Casos abiertos"
              valor={formatNumero(casosAbiertos)}
              subtexto="Recibidos o en atención en Servicio a clientes"
              cargando={cargando}
            />
          </KpiRow>
          <div className="grid gap-4 lg:grid-cols-2">
            <SectionCard titulo="Uso de la plaza">
              {cargando ? (
                <p className="text-sm text-texto-secundario">Cargando…</p>
              ) : (
                <GraficaDona
                  datos={[
                    {
                      id: "firmados",
                      etiqueta: "Firmados",
                      valor: uso.firmados,
                      tono: "serie1",
                    },
                    {
                      id: "resto",
                      etiqueta: "Sin firmar",
                      valor: uso.total - uso.firmados,
                      tono: "serie6",
                    },
                  ]}
                  formatoValor={(n) => formatCantidad(n, "local", "locales")}
                  etiqueta={`Uso de la plaza: ${formatNumero(uso.firmados)} de ${formatCantidad(uso.total, "local firmado", "locales firmados")}`}
                  centro={{
                    valor: formatPorcentaje(uso.fraccion, 0),
                    texto: `${formatNumero(uso.firmados)} de ${formatCantidad(uso.total, "local", "locales")}`,
                  }}
                />
              )}
            </SectionCard>
            <SectionCard titulo="Estatus de los locales">
              {cargando ? (
                <p className="text-sm text-texto-secundario">Cargando…</p>
              ) : (
                <GraficaBarras
                  datos={[{ plaza: plaza?.nombre ?? "", ...segmentos }]}
                  claveX="plaza"
                  series={series}
                  formatoValor={(n) => formatCantidad(n, "local", "locales")}
                  etiqueta="Locales de la plaza por estatus"
                  apilada
                  horizontal
                  alto={120}
                />
              )}
            </SectionCard>
          </div>
          <SectionCard titulo="Últimos mantenimientos" sinPadding={conMantenimiento}>
            {conMantenimiento ? (
              <UltimosMantenimientos
                filas={mantenimientos}
                cargando={cargando}
                hoyLocal={fechaHoy}
              />
            ) : (
              <p className="text-sm text-texto-secundario">
                {`No se muestran porque la solución «${solucionDe("mantenimiento-de-equipo").nombre}» está apagada.`}
              </p>
            )}
          </SectionCard>
        </div>
      )}
    </>
  );
}
