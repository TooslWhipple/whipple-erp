import { repoCuentasPorCobrar, type CuentaPorCobrar } from "@/modulos/finanzas";

import { esCuentaDeRenta } from "../dominio/rentas";

/**
 * Las rentas y recargos de un locatario en todas las sucursales, sin las
 * canceladas, de la más reciente a la más antigua. La usa el portal del
 * cliente (12b), que no depende de la sucursal activa.
 */
export async function rentasDeCliente(clienteId: string): Promise<CuentaPorCobrar[]> {
  return (await repoCuentasPorCobrar.listarTodas())
    .filter(
      (cuenta) =>
        esCuentaDeRenta(cuenta) && cuenta.clienteId === clienteId && !cuenta.cancelada,
    )
    .sort(
      (a, b) =>
        b.fechaEmision.localeCompare(a.fechaEmision) || b.folio.localeCompare(a.folio),
    );
}
