"use client";

import { useMemo, useState } from "react";
import Link from "next/link";
import { useQueryClient } from "@tanstack/react-query";
import type { ColumnDef } from "@tanstack/react-table";
import { Check, ListChecks, Play } from "lucide-react";

import {
  BarraFiltros,
  DataTable,
  EmptyState,
  EstadoError,
  KpiCard,
  KpiRow,
  MoneyAmount,
  PageHeader,
  PillsFiltro,
  SoloConPermiso,
  StatusChip,
} from "@/components/shared";
import { Button } from "@/components/ui/button";
import { repoClientes, repoProveedores } from "@/modulos/catalogos";
import {
  repoCuentasPorCobrar,
  repoCuentasPorPagar,
  repoMovimientosBancarios,
  repoPagos,
} from "@/modulos/finanzas";
import { RAIZ_CONSULTAS, useLista, useMutacion } from "@/nucleo/datos/hooks";
import { hoy, mesDe } from "@/nucleo/fechas";
import { formatFecha, formatMesAnio, formatNumero } from "@/nucleo/formato";
import { useSesion } from "@/nucleo/sesion/use-sesion";

import { repoPolizas } from "../datos/repositorios";
import { ejecutarContabilidadAutomatica } from "../datos/servicios-automaticas";
import {
  ETIQUETA_ESTATUS_POLIZA,
  ETIQUETA_TIPO_OPERACION,
  estatusDeOperaciones,
  type OperacionContable,
  type TipoOperacion,
} from "../dominio/estatus";
import { textoDeContabilidadAutomatica } from "../dominio/sugeridas";
import {
  ETIQUETA_PESTANA_OPERACIONES,
  PESTANAS_OPERACIONES,
  TONO_ESTATUS_POLIZA,
  conteoPorPestana,
  filtrarOperaciones,
  kpisDeOperaciones,
  type FiltroTipoOperacion,
  type PestanaOperaciones,
} from "./agregados";

const TIPOS: readonly TipoOperacion[] = ["VENTA", "COBRO", "COMPRA", "PAGO"];

/**
 * Estatus por operación (captura p22-3): por cada venta, cobro, compra y pago
 * del mes en curso, si está registrada, si tiene póliza y si está conciliada
 * con el banco. «Ejecutar ahora» corre la contabilidad automática.
 */
export function PantallaOperaciones() {
  const cuentasPorCobrar = useLista(repoCuentasPorCobrar);
  const cuentasPorPagar = useLista(repoCuentasPorPagar);
  const pagos = useLista(repoPagos);
  const movimientos = useLista(repoMovimientosBancarios);
  const polizas = useLista(repoPolizas);
  const clientes = useLista(repoClientes);
  const proveedores = useLista(repoProveedores);
  const clienteConsultas = useQueryClient();
  const { sucursalActivaId } = useSesion();
  const sinSucursal = sucursalActivaId === null;
  const mes = mesDe(hoy());

  const [pestana, setPestana] = useState<PestanaOperaciones>("TODAS");
  const [tipo, setTipo] = useState<FiltroTipoOperacion>("TODOS");

  const consultas = [
    cuentasPorCobrar,
    cuentasPorPagar,
    pagos,
    movimientos,
    polizas,
    clientes,
    proveedores,
  ];
  const cargando = consultas.some((consulta) => consulta.cargando);
  const error = consultas.find((consulta) => consulta.error !== null)?.error ?? null;

  const operaciones = useMemo(
    () =>
      estatusDeOperaciones(
        cuentasPorCobrar.datos,
        cuentasPorPagar.datos,
        pagos.datos,
        movimientos.datos,
        polizas.datos,
        mes,
      ),
    [
      cuentasPorCobrar.datos,
      cuentasPorPagar.datos,
      pagos.datos,
      movimientos.datos,
      polizas.datos,
      mes,
    ],
  );
  const nombres = useMemo(
    () =>
      new Map([
        ...clientes.datos.map((cliente) => [cliente.id, cliente.nombre] as const),
        ...proveedores.datos.map(
          (proveedor) => [proveedor.id, proveedor.nombre] as const,
        ),
      ]),
    [clientes.datos, proveedores.datos],
  );
  const filas = filtrarOperaciones(operaciones, pestana, tipo);
  const conteo = conteoPorPestana(operaciones, tipo);
  const kpis = kpisDeOperaciones(operaciones);
  const filtrando = pestana !== "TODAS" || tipo !== "TODOS";

  const ejecutar = useMutacion({
    ejecutar: () => ejecutarContabilidadAutomatica(),
    exito: (resultado) => `${textoDeContabilidadAutomatica(resultado)}.`,
  });

  const columnas: ColumnDef<OperacionContable>[] = [
    {
      accessorKey: "fecha",
      header: "Fecha",
      cell: ({ row }) => formatFecha(row.original.fecha),
    },
    {
      id: "operacion",
      header: "Operación",
      accessorFn: (operacion) => ETIQUETA_TIPO_OPERACION[operacion.tipo],
      cell: ({ row }) => (
        <span>
          {ETIQUETA_TIPO_OPERACION[row.original.tipo]}
          {row.original.deCfdi ? (
            <span className="ml-1.5 text-xs text-texto-secundario">CFDI</span>
          ) : null}
        </span>
      ),
    },
    {
      id: "origen",
      header: "Origen",
      accessorFn: (operacion) =>
        `${operacion.folio} ${nombres.get(operacion.terceroId) ?? ""}`,
      cell: ({ row }) => (
        <div className="flex flex-col">
          <span className="font-mono text-xs">{row.original.folio}</span>
          <span className="block max-w-56 truncate text-xs text-texto-secundario">
            {nombres.get(row.original.terceroId) ?? "—"}
          </span>
        </div>
      ),
    },
    {
      accessorKey: "importe",
      header: "Importe",
      cell: ({ row }) => <MoneyAmount valor={row.original.importe} />,
      meta: { alinear: "derecha" },
    },
    {
      id: "registrada",
      header: "Registrada",
      accessorFn: () => "Registrada",
      cell: () => (
        <span className="inline-flex items-center gap-1 text-exito">
          <Check aria-hidden className="size-4" />
          <span className="sr-only">Registrada</span>
        </span>
      ),
    },
    {
      id: "poliza",
      header: "Póliza",
      accessorFn: (operacion) => ETIQUETA_ESTATUS_POLIZA[operacion.estatus],
      cell: ({ row }) => {
        const { estatus, polizaId, polizaFolio } = row.original;
        const chip = (
          <StatusChip
            tono={TONO_ESTATUS_POLIZA[estatus]}
            etiqueta={ETIQUETA_ESTATUS_POLIZA[estatus]}
          />
        );
        if (estatus === "GENERADA") {
          return (
            <Link
              href="/contabilidad/polizas"
              className="inline-flex items-center gap-1.5 hover:underline"
              title={polizaFolio}
            >
              {chip}
            </Link>
          );
        }
        if (estatus === "POR_CONFIRMAR" && polizaId) {
          return (
            <Link
              href={`/contabilidad/polizas-por-confirmar?id=${polizaId}`}
              className="inline-flex items-center gap-1.5 hover:underline"
              title={polizaFolio}
            >
              {chip}
            </Link>
          );
        }
        return chip;
      },
    },
    {
      id: "conciliado",
      header: "Conciliado",
      accessorFn: (operacion) => (operacion.conciliado ? "Conciliado con banco" : ""),
      cell: ({ row }) =>
        row.original.tipo === "COBRO" || row.original.tipo === "PAGO" ? (
          row.original.conciliado ? (
            <StatusChip tono="verde" etiqueta="Conciliado con banco" />
          ) : (
            <span className="text-xs text-texto-secundario">Sin conciliar</span>
          )
        ) : (
          <span className="text-texto-secundario">—</span>
        ),
    },
  ];

  return (
    <>
      <PageHeader
        titulo="Estatus por operación"
        conteo={operaciones.length}
        descripcion={`Cada operación de ${formatMesAnio(mes)}: registrada, con póliza y conciliada con el banco. Solo el mes en curso: los meses sembrados traen pólizas resumen sin liga a cada operación.`}
        acciones={
          <SoloConPermiso permiso="contabilidad.operaciones.ejecutar">
            <Button
              disabled={cargando || sinSucursal || ejecutar.pendiente}
              title={sinSucursal ? "Elige una sucursal" : undefined}
              onClick={() => void ejecutar.ejecutar(undefined)}
            >
              <Play aria-hidden />
              {ejecutar.pendiente ? "Ejecutando…" : "Ejecutar ahora"}
            </Button>
          </SoloConPermiso>
        }
      />

      {sinSucursal ? (
        <p role="alert" className="text-sm text-atencion">
          Elige una sucursal: la contabilidad automática corre en la sucursal activa.
        </p>
      ) : null}

      {error ? (
        <EstadoError
          error={error}
          onReintentar={() =>
            void clienteConsultas.invalidateQueries({ queryKey: [RAIZ_CONSULTAS] })
          }
        />
      ) : (
        <>
          <KpiRow>
            <KpiCard
              etiqueta="Operaciones"
              valor={formatNumero(kpis.operaciones)}
              subtexto={formatMesAnio(mes)}
              cargando={cargando}
            />
            <KpiCard
              etiqueta="Con póliza"
              valor={formatNumero(kpis.generadas)}
              tono={kpis.generadas > 0 ? "positivo" : "neutro"}
              cargando={cargando}
              onClick={() => setPestana("GENERADAS")}
              activo={pestana === "GENERADAS"}
            />
            <KpiCard
              etiqueta="Por confirmar"
              valor={formatNumero(kpis.porConfirmar)}
              tono={kpis.porConfirmar > 0 ? "alerta" : "neutro"}
              cargando={cargando}
              onClick={() => setPestana("POR_CONFIRMAR")}
              activo={pestana === "POR_CONFIRMAR"}
            />
            <KpiCard
              etiqueta="Pendientes"
              valor={formatNumero(kpis.pendientes)}
              subtexto={
                kpis.fueraDeMoneda > 0
                  ? `${formatNumero(kpis.fueraDeMoneda)} en dólares, sin póliza`
                  : "Sin póliza"
              }
              tono={kpis.pendientes > 0 ? "peligro" : "neutro"}
              cargando={cargando}
              onClick={() => setPestana("PENDIENTES")}
              activo={pestana === "PENDIENTES"}
            />
            <KpiCard
              etiqueta="Conciliadas"
              valor={formatNumero(kpis.conciliadas)}
              subtexto="Cobros y pagos con banco"
              cargando={cargando}
            />
          </KpiRow>

          <div className="flex flex-col gap-3">
            <BarraFiltros
              onLimpiar={
                filtrando
                  ? () => {
                      setPestana("TODAS");
                      setTipo("TODOS");
                    }
                  : undefined
              }
            >
              <PillsFiltro<PestanaOperaciones>
                etiqueta="Póliza"
                valor={pestana}
                onChange={setPestana}
                opciones={PESTANAS_OPERACIONES.map((valor) => ({
                  valor,
                  etiqueta: ETIQUETA_PESTANA_OPERACIONES[valor],
                  conteo: conteo[valor],
                }))}
              />
            </BarraFiltros>
            <PillsFiltro<FiltroTipoOperacion>
              etiqueta="Tipo"
              valor={tipo}
              onChange={setTipo}
              opciones={[
                { valor: "TODOS", etiqueta: "Todas las operaciones" },
                ...TIPOS.map((valor) => ({
                  valor,
                  etiqueta: ETIQUETA_TIPO_OPERACION[valor],
                })),
              ]}
            />
            <DataTable
              columnas={columnas}
              datos={filas}
              cargando={cargando}
              idDeFila={(operacion) => operacion.id}
              exportar={{ nombreArchivo: "estatus-por-operacion" }}
              filtrosActivos={filtrando}
              onLimpiarFiltros={() => {
                setPestana("TODAS");
                setTipo("TODOS");
              }}
              ocultarEnMovil={["registrada", "conciliado"]}
              vacio={
                <EmptyState
                  icono={ListChecks}
                  titulo="Sin operaciones este mes"
                  descripcion="Las ventas, cobros, compras y pagos del mes aparecerán aquí con el estatus de su póliza."
                />
              }
            />
          </div>
        </>
      )}
    </>
  );
}
