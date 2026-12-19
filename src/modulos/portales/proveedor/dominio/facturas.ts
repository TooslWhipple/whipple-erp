import { totalRecibidoDeOrden, type OrdenCompra } from "@/modulos/compras";
import {
  estadoDeCuenta,
  estadoDeDiscrepancia,
  resumenDeFacturacion,
  type CuentaPorPagar,
  type DocumentoDeProveedor,
  type EstadoDiscrepancia,
  type Pago,
} from "@/modulos/finanzas";
import type { FechaISO } from "@/nucleo/tipos";

import type { FacturacionDePedido, FilaDeCobro, FilaDeFactura } from "./tipos";

/*
 * Facturas, cobros y documentos del proveedor (decisión 12 del sub-plan 10c,
 * lógica de `getInvoices` de foly). Lo facturado contra lo recibido no se
 * arma aquí: es `resumenDeFacturacion` y `estadoDeDiscrepancia` del 07 con el
 * total recibido de `totalRecibidoDeOrden`.
 */

/**
 * Cómo ve el proveedor la conciliación de un pedido (decisión 12): «Con
 * diferencia» en vez del «Pendiente» interno de Finanzas. El tono es
 * `TONO_ESTADO_DISCREPANCIA` del 07.
 */
export const ETIQUETA_FACTURACION: Readonly<Record<EstadoDiscrepancia, string>> = {
  PENDIENTE: "Con diferencia",
  CONCILIADA: "Conciliada",
};

/** Las cuentas por pagar del proveedor que no están canceladas. */
function cuentasVigentes(
  cuentas: readonly CuentaPorPagar[],
  proveedorId: string,
): CuentaPorPagar[] {
  return cuentas.filter((c) => c.proveedorId === proveedorId && !c.cancelada);
}

/**
 * Sus cuentas por pagar no canceladas, de la que vence antes a la que vence
 * después (las que no tienen vencimiento, al final), con el folio de la orden
 * que las originó.
 */
export function facturasDeProveedor(
  cuentas: readonly CuentaPorPagar[],
  ordenes: readonly Pick<OrdenCompra, "folio" | "cuentaPorPagarId">[],
  proveedorId: string,
  hoy: FechaISO,
): FilaDeFactura[] {
  const folioDeOrden = new Map(
    ordenes.flatMap((o) => (o.cuentaPorPagarId ? [[o.cuentaPorPagarId, o.folio]] : [])),
  );
  return cuentasVigentes(cuentas, proveedorId)
    .map((cuenta) => {
      const folioOrden = folioDeOrden.get(cuenta.id);
      return {
        id: cuenta.id,
        folio: cuenta.folio,
        fechaEmision: cuenta.fechaEmision,
        ...(cuenta.fechaVencimiento ? { fechaVencimiento: cuenta.fechaVencimiento } : {}),
        total: cuenta.total,
        pagado: cuenta.pagado,
        saldo: cuenta.saldo,
        estado: estadoDeCuenta(cuenta, hoy),
        ...(folioOrden ? { folioOrden } : {}),
      };
    })
    .sort(
      (a, b) =>
        (a.fechaVencimiento ?? "9999-12-31").localeCompare(
          b.fechaVencimiento ?? "9999-12-31",
        ) || a.folio.localeCompare(b.folio),
    );
}

/**
 * Los pagos que le hicimos (tipo `PAGO`) sobre sus cuentas no canceladas, del
 * más reciente al más antiguo, sin quién los registró ni la cuenta bancaria.
 */
export function cobrosDeProveedor(
  pagos: readonly Pago[],
  cuentas: readonly CuentaPorPagar[],
  proveedorId: string,
): FilaDeCobro[] {
  const folios = new Map(
    cuentasVigentes(cuentas, proveedorId).map((c) => [c.id, c.folio]),
  );
  return pagos
    .filter((pago) => pago.tipo === "PAGO" && folios.has(pago.cuentaId))
    .sort((a, b) => b.fecha.localeCompare(a.fecha))
    .map((pago) => ({
      id: pago.id,
      fecha: pago.fecha,
      monto: pago.monto,
      metodo: pago.metodo,
      ...(pago.referencia ? { referencia: pago.referencia } : {}),
      folioFactura: folios.get(pago.cuentaId) ?? "",
    }));
}

/**
 * Por cada orden suya con documentos ligados por Finanzas: lo facturado, las
 * notas de crédito, lo recibido, la diferencia y el estado, con sus
 * documentos. De la orden más reciente a la más antigua.
 */
export function facturacionPorPedido(
  ordenes: readonly OrdenCompra[],
  documentos: readonly DocumentoDeProveedor[],
  proveedorId: string,
): FacturacionDePedido[] {
  return ordenes
    .filter((orden) => orden.proveedorId === proveedorId)
    .sort((a, b) => b.fecha.localeCompare(a.fecha))
    .flatMap((orden) => {
      const propios = documentos
        .filter((d) => d.ordenId === orden.id && d.proveedorId === proveedorId)
        .sort((a, b) => a.fecha.localeCompare(b.fecha));
      if (propios.length === 0) {
        return [];
      }
      const resumen = resumenDeFacturacion(propios, totalRecibidoDeOrden(orden));
      return [
        {
          ordenId: orden.id,
          folio: orden.folio,
          facturado: resumen.totalFacturado,
          notasDeCredito: resumen.totalNotasDeCredito,
          recibido: resumen.totalRecibido,
          diferencia: resumen.discrepancia,
          estado: estadoDeDiscrepancia(resumen),
          documentos: propios.map((d) => ({
            id: d.id,
            tipo: d.tipo,
            folio: d.folio,
            fecha: d.fecha,
            total: d.total,
          })),
        },
      ];
    });
}
