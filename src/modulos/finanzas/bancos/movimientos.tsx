"use client";

import { useMemo } from "react";
import Link from "next/link";
import type { ColumnDef } from "@tanstack/react-table";
import { Landmark, RotateCcw } from "lucide-react";

import { DataTable, EmptyState, MoneyAmount } from "@/components/shared";
import { Button } from "@/components/ui/button";
import { Checkbox } from "@/components/ui/checkbox";
import type { Cliente, Proveedor } from "@/modulos/catalogos";
import { useMutacion } from "@/nucleo/datos/hooks";
import { formatFecha } from "@/nucleo/formato";
import { usePermiso } from "@/nucleo/sesion/use-sesion";

import { movimientosConSaldo } from "../dominio/bancos";
import type {
  CuentaBancaria,
  CuentaPorCobrar,
  CuentaPorPagar,
  MovimientoBancario,
  Pago,
} from "../dominio/tipos";
import { cambiarConciliacion } from "../datos/servicios";

/** De dónde viene un movimiento que nació de un cobro o un pago (decisión 16). */
interface OrigenMovimiento {
  tipo: Pago["tipo"];
  folio: string;
  tercero: string;
}

interface FilaMovimiento extends MovimientoBancario {
  saldo: number;
  origen?: OrigenMovimiento;
}

const RUTA_DE_TIPO: Record<Pago["tipo"], string> = {
  COBRO: "/finanzas/cuentas-por-cobrar",
  PAGO: "/finanzas/cuentas-por-pagar",
};

/**
 * Movimientos de una cuenta bancaria con su saldo acumulado. Uno que viene de
 * un pago muestra el folio de su cuenta y el tercero, y enlaza a la lista de
 * cuentas solo con el permiso `ver` de esa pantalla. Se marca y desmarca la
 * conciliación; un movimiento manual se corrige con su inverso.
 */
export function MovimientosDeCuenta({
  cuenta,
  movimientos,
  pagos,
  cuentasPorCobrar,
  cuentasPorPagar,
  clientes,
  proveedores,
  cargando,
  onInverso,
}: {
  cuenta: CuentaBancaria;
  movimientos: readonly MovimientoBancario[];
  pagos: readonly Pago[];
  cuentasPorCobrar: readonly CuentaPorCobrar[];
  cuentasPorPagar: readonly CuentaPorPagar[];
  clientes: readonly Cliente[];
  proveedores: readonly Proveedor[];
  cargando: boolean;
  onInverso: (movimiento: MovimientoBancario) => void;
}) {
  const puedeConciliar = usePermiso("finanzas.bancos.editar");
  const puedeCrear = usePermiso("finanzas.bancos.crear");
  const verCobrar = usePermiso("finanzas.cuentas-por-cobrar.ver");
  const verPagar = usePermiso("finanzas.cuentas-por-pagar.ver");
  const conciliar = useMutacion({
    ejecutar: ({ id, conciliado }: { id: string; conciliado: boolean }) =>
      cambiarConciliacion(id, conciliado),
    exito: (movimiento) =>
      movimiento.conciliado ? "Movimiento conciliado." : "Conciliación desmarcada.",
  });

  const filas = useMemo((): FilaMovimiento[] => {
    const porPago = new Map(pagos.map((pago) => [pago.id, pago]));
    const cobrar = new Map(cuentasPorCobrar.map((c) => [c.id, c]));
    const pagar = new Map(cuentasPorPagar.map((c) => [c.id, c]));
    const nombreCliente = new Map(clientes.map((c) => [c.id, c.nombre]));
    const nombreProveedor = new Map(proveedores.map((p) => [p.id, p.nombre]));
    return movimientosConSaldo(cuenta, movimientos).map((movimiento) => {
      const pago = movimiento.pagoId ? porPago.get(movimiento.pagoId) : undefined;
      if (!pago) {
        return movimiento;
      }
      const deCobro = pago.tipo === "COBRO" ? cobrar.get(pago.cuentaId) : undefined;
      const dePago = pago.tipo === "PAGO" ? pagar.get(pago.cuentaId) : undefined;
      return {
        ...movimiento,
        origen: {
          tipo: pago.tipo,
          folio: (deCobro ?? dePago)?.folio ?? "",
          tercero:
            (deCobro
              ? nombreCliente.get(deCobro.clienteId)
              : dePago
                ? nombreProveedor.get(dePago.proveedorId)
                : undefined) ?? "",
        },
      };
    });
  }, [
    cuenta,
    movimientos,
    pagos,
    cuentasPorCobrar,
    cuentasPorPagar,
    clientes,
    proveedores,
  ]);

  const columnas: ColumnDef<FilaMovimiento>[] = [
    {
      id: "fecha",
      header: "Fecha",
      accessorFn: (fila) => fila.fecha,
      cell: ({ row }) => (
        <span className="tabular-nums">{formatFecha(row.original.fecha)}</span>
      ),
    },
    {
      id: "concepto",
      header: "Concepto",
      accessorFn: (fila) =>
        fila.origen
          ? `${fila.concepto} ${fila.origen.folio} ${fila.origen.tercero}`
          : fila.concepto,
      cell: ({ row }) => {
        const { origen } = row.original;
        const puedeVer = origen
          ? origen.tipo === "COBRO"
            ? verCobrar
            : verPagar
          : false;
        return (
          <div className="flex min-w-0 items-baseline gap-2">
            <span className="truncate">
              {origen ? (
                <>
                  {origen.tipo === "COBRO" ? "Cobro" : "Pago"}{" "}
                  <span className="font-mono text-xs">{origen.folio}</span>
                  {origen.tercero ? (
                    <span className="text-texto-secundario"> · {origen.tercero}</span>
                  ) : null}
                </>
              ) : (
                row.original.concepto
              )}
            </span>
            {origen && puedeVer ? (
              <Link
                href={RUTA_DE_TIPO[origen.tipo]}
                className="shrink-0 text-xs text-marca underline-offset-4 hover:underline"
              >
                {origen.tipo === "COBRO"
                  ? "Ver cuentas por cobrar"
                  : "Ver cuentas por pagar"}
              </Link>
            ) : null}
          </div>
        );
      },
    },
    {
      id: "ingreso",
      header: "Ingreso",
      accessorFn: (fila) => (fila.tipo === "INGRESO" ? fila.monto : 0),
      cell: ({ row }) =>
        row.original.tipo === "INGRESO" ? (
          <MoneyAmount valor={row.original.monto} moneda={cuenta.moneda} />
        ) : (
          <span className="text-texto-terciario">—</span>
        ),
      meta: { alinear: "derecha" },
    },
    {
      id: "egreso",
      header: "Egreso",
      accessorFn: (fila) => (fila.tipo === "EGRESO" ? fila.monto : 0),
      cell: ({ row }) =>
        row.original.tipo === "EGRESO" ? (
          <MoneyAmount valor={row.original.monto} moneda={cuenta.moneda} />
        ) : (
          <span className="text-texto-terciario">—</span>
        ),
      meta: { alinear: "derecha" },
    },
    {
      id: "saldo",
      header: "Saldo",
      accessorFn: (fila) => fila.saldo,
      cell: ({ row }) => (
        <MoneyAmount
          valor={row.original.saldo}
          moneda={cuenta.moneda}
          className="font-medium"
        />
      ),
      meta: { alinear: "derecha" },
    },
    {
      id: "conciliado",
      header: "Conciliado",
      accessorFn: (fila) => (fila.conciliado ? "Sí" : "No"),
      cell: ({ row }) =>
        puedeConciliar ? (
          <Checkbox
            checked={row.original.conciliado}
            disabled={conciliar.pendiente}
            aria-label={
              row.original.conciliado
                ? `Desmarcar la conciliación del movimiento del ${formatFecha(row.original.fecha)}`
                : `Marcar como conciliado el movimiento del ${formatFecha(row.original.fecha)}`
            }
            onCheckedChange={(marcado) =>
              void conciliar.ejecutar({
                id: row.original.id,
                conciliado: marcado === true,
              })
            }
          />
        ) : row.original.conciliado ? (
          "Sí"
        ) : (
          <span className="text-texto-secundario">No</span>
        ),
    },
    ...(puedeCrear && cuenta.activa
      ? [
          {
            id: "acciones",
            header: () => <span className="sr-only">Acciones</span>,
            enableSorting: false,
            cell: ({ row }: { row: { original: FilaMovimiento } }) =>
              row.original.pagoId === undefined ? (
                <Button
                  variant="ghost"
                  size="icon-sm"
                  aria-label={`Registrar el inverso de «${row.original.concepto}»`}
                  onClick={() => onInverso(row.original)}
                >
                  <RotateCcw aria-hidden />
                </Button>
              ) : null,
          } satisfies ColumnDef<FilaMovimiento>,
        ]
      : []),
  ];

  return (
    <DataTable
      columnas={columnas}
      datos={filas}
      cargando={cargando}
      idDeFila={(fila) => fila.id}
      busqueda={{ marcador: "Buscar por concepto, folio o tercero" }}
      exportar={{ nombreArchivo: `movimientos-${cuenta.banco}-${cuenta.terminacion}` }}
      ocultarEnMovil={["conciliado"]}
      vacio={
        <EmptyState
          icono={Landmark}
          titulo="Sin movimientos"
          descripcion="Aquí caen los cobros y pagos que registres con esta cuenta, y los movimientos manuales."
        />
      }
    />
  );
}
