import type { Cliente } from "@/modulos/catalogos";
import type { CuentaPorCobrar, Pago } from "@/modulos/finanzas";

/** Valor que se enseña cuando la factura no tiene cliente. */
const SIN_DATO = "—";

export interface DatosFiscales {
  usoCfdi: string;
  regimenReceptor: string;
  metodoPago: string;
  formaPago: string;
}

/**
 * Datos fiscales que ve el contador en una factura de ventas, derivados sin
 * cambiar el modelo guardado (son de demostración, no sustituyen el timbrado):
 * - uso CFDI: siempre G03;
 * - régimen: 601 persona moral, 612 persona física;
 * - método: PUE con forma 03 solo si la cuenta por cobrar quedó saldada y todos
 *   sus pagos llevan la fecha de emisión; si no, PPD con forma 99.
 */
export function datosFiscales(
  cliente: Pick<Cliente, "tipoPersona"> | undefined,
  cuenta: Pick<CuentaPorCobrar, "saldo" | "fechaEmision"> | undefined,
  pagos: readonly Pick<Pago, "fecha">[],
): DatosFiscales {
  const usoCfdi = "G03 Gastos en general";
  if (!cliente) {
    return {
      usoCfdi,
      regimenReceptor: SIN_DATO,
      metodoPago: SIN_DATO,
      formaPago: SIN_DATO,
    };
  }
  const regimenReceptor =
    cliente.tipoPersona === "MORAL"
      ? "601 General de Ley Personas Morales"
      : "612 Personas Físicas con Actividades Empresariales";
  const alContado =
    cuenta !== undefined &&
    cuenta.saldo === 0 &&
    pagos.every((pago) => pago.fecha === cuenta.fechaEmision);
  return {
    usoCfdi,
    regimenReceptor,
    metodoPago: alContado ? "PUE" : "PPD",
    formaPago: alContado ? "03 Transferencia" : "99 Por definir",
  };
}
