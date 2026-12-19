"use client";

import { useMemo, useState } from "react";
import { useQueryClient } from "@tanstack/react-query";
import type { ColumnDef } from "@tanstack/react-table";
import { Inbox } from "lucide-react";

import {
  BarraFiltros,
  DataTable,
  DialogoConfirmar,
  EmptyState,
  EstadoError,
  KpiCard,
  KpiRow,
  MoneyAmount,
  PageHeader,
  PillsFiltro,
  SegmentedControl,
  StatusChip,
} from "@/components/shared";
import { Button } from "@/components/ui/button";
import { repoCategorias, repoClientes, repoProveedores } from "@/modulos/catalogos";
import { repoProyectos } from "@/modulos/proyectos";
import { RAIZ_CONSULTAS, useConsulta, useLista, useMutacion } from "@/nucleo/datos/hooks";
import { hoy } from "@/nucleo/fechas";
import { formatFecha, formatMonedaCompacta, formatNumero } from "@/nucleo/formato";
import { repoEmpresas } from "@/nucleo/sesion/repositorios";
import { usePermiso } from "@/nucleo/sesion/use-sesion";

import {
  ETIQUETA_ESTADO_FACTURA_SAT,
  TONO_ESTADO_FACTURA_SAT,
  puedeRegistrarse,
} from "../dominio/buzon";
import type { FacturaSat, TipoFacturaSat } from "../dominio/tipos";
import { repoCuentasPorPagar, repoFacturasSat } from "../datos/repositorios";
import { descartarFacturaSat } from "../datos/servicios-buzon";
import {
  conteoPorEstadoFactura,
  filtrarFacturas,
  kpisBuzon,
  ultimaSincronizacion,
  type FiltroEstadoFactura,
} from "./agregados";
import { DialogoRegistrar, type AlRegistrarFactura } from "./dialogo-registrar";
import { TarjetaConexion } from "./tarjeta-conexion";

const ETIQUETA_PESTANA: Record<FiltroEstadoFactura, string> = {
  TODAS: "Todas",
  NUEVA: "Nuevas",
  REGISTRADA: "Registradas",
  DESCARTADA: "Descartadas",
};

const PESTANAS: readonly FiltroEstadoFactura[] = [
  "TODAS",
  "NUEVA",
  "REGISTRADA",
  "DESCARTADA",
];

/**
 * Buzón SAT (simulado): las facturas que "caen" del SAT y se registran como
 * cuentas por pagar (recibidas) o por cobrar (emitidas), o se descartan.
 * `alRegistrar` (opcional) corre después de registrar cada factura: lo usa la
 * contabilidad automática para sugerir la póliza.
 */
export function PantallaBuzonSat({ alRegistrar }: { alRegistrar?: AlRegistrarFactura }) {
  const facturas = useLista(repoFacturasSat);
  const empresas = useLista(repoEmpresas);
  const proveedores = useLista(repoProveedores);
  const clientes = useLista(repoClientes);
  const categorias = useLista(repoCategorias);
  const proyectos = useLista(repoProyectos);
  const cuentasPorPagar = useConsulta([repoCuentasPorPagar.coleccion, "todas"], () =>
    repoCuentasPorPagar.listarTodas(),
  );
  const puedeRegistrar = usePermiso("finanzas.buzon-sat.registrar");
  const clienteConsultas = useQueryClient();
  const fechaHoy = hoy();

  const [tipo, setTipo] = useState<TipoFacturaSat>("RECIBIDA");
  const [estado, setEstado] = useState<FiltroEstadoFactura>("NUEVA");
  const [registrando, setRegistrando] = useState<FacturaSat | null>(null);
  const [descartando, setDescartando] = useState<FacturaSat | null>(null);

  const consultas = [
    facturas,
    empresas,
    proveedores,
    clientes,
    categorias,
    proyectos,
    cuentasPorPagar,
  ];
  const cargando = consultas.some((consulta) => consulta.cargando);
  const error = consultas.find((consulta) => consulta.error !== null)?.error ?? null;

  const filas = useMemo(
    () => filtrarFacturas(facturas.datos, tipo, estado),
    [facturas.datos, tipo, estado],
  );
  const conteo = conteoPorEstadoFactura(facturas.datos, tipo);
  const kpis = kpisBuzon(facturas.datos, fechaHoy);
  const empresa = empresas.datos.find((e) => e.activa) ?? empresas.datos[0];

  const descartar = useMutacion({
    ejecutar: (factura: FacturaSat) => descartarFacturaSat(factura.id),
    exito: (factura) => `Factura ${factura.folio} descartada.`,
  });

  const recibidas = tipo === "RECIBIDA";
  const columnas: ColumnDef<FacturaSat>[] = [
    {
      id: "fecha",
      header: "Fecha",
      accessorFn: (factura) => factura.fecha,
      cell: ({ row }) => (
        <span className="tabular-nums">{formatFecha(row.original.fecha)}</span>
      ),
    },
    {
      id: "folio",
      header: "Folio",
      accessorFn: (factura) => `${factura.folio} ${factura.uuid}`,
      cell: ({ row }) => <span className="font-mono text-xs">{row.original.folio}</span>,
      meta: { etiquetaCsv: "Folio", valorCsv: (factura) => factura.folio },
    },
    {
      id: "tercero",
      header: recibidas ? "Emisor" : "Receptor",
      accessorFn: (factura) =>
        recibidas
          ? `${factura.nombreEmisor} ${factura.rfcEmisor}`
          : `${factura.nombreReceptor} ${factura.rfcReceptor}`,
      cell: ({ row }) => (
        <div className="flex min-w-0 items-baseline gap-2">
          <span className="truncate font-medium">
            {recibidas ? row.original.nombreEmisor : row.original.nombreReceptor}
          </span>
          <span className="shrink-0 font-mono text-xs text-texto-secundario">
            {recibidas ? row.original.rfcEmisor : row.original.rfcReceptor}
          </span>
        </div>
      ),
    },
    {
      id: "concepto",
      header: "Concepto",
      accessorFn: (factura) => factura.concepto,
      cell: ({ row }) => (
        <span className="block max-w-56 truncate text-texto-secundario">
          {row.original.concepto}
        </span>
      ),
    },
    {
      id: "total",
      header: "Total",
      accessorFn: (factura) => factura.total,
      cell: ({ row }) => (
        <MoneyAmount
          valor={row.original.total}
          moneda={row.original.moneda}
          className="font-medium"
        />
      ),
      meta: { alinear: "derecha" },
    },
    {
      id: "estado",
      header: "Estado",
      accessorFn: (factura) => ETIQUETA_ESTADO_FACTURA_SAT[factura.estado],
      cell: ({ row }) => (
        <StatusChip
          tono={TONO_ESTADO_FACTURA_SAT[row.original.estado]}
          etiqueta={ETIQUETA_ESTADO_FACTURA_SAT[row.original.estado]}
        />
      ),
    },
    ...(puedeRegistrar
      ? [
          {
            id: "acciones",
            header: () => <span className="sr-only">Acciones</span>,
            enableSorting: false,
            cell: ({ row }: { row: { original: FacturaSat } }) =>
              puedeRegistrarse(row.original) ? (
                <div className="flex justify-end gap-1.5">
                  <Button
                    variant="ghost"
                    size="sm"
                    onClick={() => setDescartando(row.original)}
                  >
                    Descartar
                  </Button>
                  <Button
                    variant="outline"
                    size="sm"
                    onClick={() => setRegistrando(row.original)}
                  >
                    Registrar
                  </Button>
                </div>
              ) : null,
          } satisfies ColumnDef<FacturaSat>,
        ]
      : []),
  ];

  return (
    <>
      <PageHeader
        titulo="Buzón SAT"
        conteo={facturas.datos.length}
        descripcion="Las facturas que te emiten y que emites llegan aquí; regístralas para convertirlas en cuentas."
      />

      {error ? (
        <EstadoError
          error={error}
          onReintentar={() =>
            void clienteConsultas.invalidateQueries({ queryKey: [RAIZ_CONSULTAS] })
          }
        />
      ) : (
        <>
          <TarjetaConexion
            rfc={empresa?.rfc}
            ultima={ultimaSincronizacion(facturas.datos)}
            cargando={cargando}
          />

          <KpiRow>
            <KpiCard
              etiqueta="Nuevas"
              valor={formatNumero(kpis.nuevas)}
              subtexto="Por registrar o descartar"
              tono={kpis.nuevas > 0 ? "alerta" : "neutro"}
              cargando={cargando}
              onClick={() => setEstado(estado === "NUEVA" ? "TODAS" : "NUEVA")}
              activo={estado === "NUEVA"}
            />
            <KpiCard
              etiqueta="Registradas en el mes"
              valor={formatNumero(kpis.registradasEnElMes)}
              subtexto="Convertidas en cuentas"
              cargando={cargando}
            />
            <KpiCard
              etiqueta="Importe por registrar"
              valor={formatMonedaCompacta(kpis.porRegistrar)}
              subtexto="Total de las nuevas"
              cargando={cargando}
            />
          </KpiRow>

          <div className="flex flex-col gap-3">
            <SegmentedControl<TipoFacturaSat>
              etiqueta="Tipo de factura"
              valor={tipo}
              onChange={setTipo}
              opciones={[
                { valor: "RECIBIDA", etiqueta: "Recibidas" },
                { valor: "EMITIDA", etiqueta: "Emitidas" },
              ]}
            />
            <BarraFiltros
              onLimpiar={estado !== "TODAS" ? () => setEstado("TODAS") : undefined}
            >
              <PillsFiltro<FiltroEstadoFactura>
                etiqueta="Estado"
                valor={estado}
                onChange={setEstado}
                opciones={PESTANAS.map((valor) => ({
                  valor,
                  etiqueta: ETIQUETA_PESTANA[valor],
                  conteo: conteo[valor],
                }))}
              />
            </BarraFiltros>
            <DataTable
              columnas={columnas}
              datos={filas}
              cargando={cargando}
              idDeFila={(factura) => factura.id}
              busqueda={{
                marcador: recibidas
                  ? "Buscar por folio, emisor, RFC o concepto"
                  : "Buscar por folio, receptor, RFC o concepto",
              }}
              exportar={{
                nombreArchivo: recibidas ? "buzon-recibidas" : "buzon-emitidas",
              }}
              filtrosActivos={estado !== "TODAS"}
              onLimpiarFiltros={() => setEstado("TODAS")}
              ocultarEnMovil={["folio", "concepto"]}
              vacio={
                <EmptyState
                  icono={Inbox}
                  titulo="El buzón está vacío"
                  descripcion="Sincroniza para traer las facturas más recientes del SAT."
                />
              }
            />
          </div>
        </>
      )}

      {registrando ? (
        <DialogoRegistrar
          abierto
          onAbiertoChange={(abrir) => !abrir && setRegistrando(null)}
          factura={registrando}
          proveedores={proveedores.datos}
          clientes={clientes.datos}
          categorias={categorias.datos}
          proyectos={proyectos.datos}
          cuentasPorPagar={cuentasPorPagar.datos ?? []}
          alRegistrar={alRegistrar}
        />
      ) : null}

      <DialogoConfirmar
        abierto={descartando !== null}
        onAbiertoChange={(abrir) => !abrir && setDescartando(null)}
        destructivo
        titulo={`¿Descartar la factura ${descartando?.folio ?? ""}?`}
        descripcion="Sale de las pendientes y no genera ninguna cuenta. Úsalo para duplicados o facturas que no te corresponden."
        textoConfirmar="Descartar factura"
        onConfirmar={async () => {
          if (descartando) {
            const resultado = await descartar.ejecutar(descartando);
            if (resultado.ok) {
              setDescartando(null);
            }
          }
        }}
      />
    </>
  );
}
