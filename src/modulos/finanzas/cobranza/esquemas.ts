import type { DatosDeCobro, FormaDeCobro } from "../dominio/cobro";

/*
 * Modelo del formulario de cobro rápido. La validación es la del dominio
 * (`validarCobro`): aquí solo se lleva el formulario a `DatosDeCobro`,
 * dejando fuera lo que no pide la forma elegida.
 */

export interface CobroFormulario {
  clienteId: string;
  cuentaId: string;
  forma: FormaDeCobro;
  monto: number | undefined;
  montoRecibido: number | undefined;
  claveRastreo: string;
  ultimosCuatro: string;
  autorizacion: string;
  bancoEmisor: string;
  numeroCheque: string;
  cuentaBancariaId: string;
}

/** Los campos de la forma de pago: los que lleva cualquier formulario de cobro. */
export type CamposDeFormaDeCobro = Omit<
  CobroFormulario,
  "clienteId" | "cuentaId" | "monto"
>;

/** La forma de pago vacía (efectivo, sin datos): la base de todo formulario de cobro. */
export const FORMA_DE_COBRO_VACIA: CamposDeFormaDeCobro = {
  forma: "EFECTIVO",
  montoRecibido: undefined,
  claveRastreo: "",
  ultimosCuatro: "",
  autorizacion: "",
  bancoEmisor: "",
  numeroCheque: "",
  cuentaBancariaId: "",
};

export const COBRO_VACIO: CobroFormulario = {
  clienteId: "",
  cuentaId: "",
  monto: undefined,
  ...FORMA_DE_COBRO_VACIA,
};

export function datosDeFormulario(valores: CamposDeFormaDeCobro): DatosDeCobro {
  switch (valores.forma) {
    case "EFECTIVO":
      return valores.montoRecibido === undefined
        ? {}
        : { montoRecibido: valores.montoRecibido };
    case "TRANSFERENCIA":
      return {
        claveRastreo: valores.claveRastreo,
        cuentaBancariaId: valores.cuentaBancariaId,
      };
    case "TARJETA":
      return {
        ultimosCuatro: valores.ultimosCuatro,
        autorizacion: valores.autorizacion,
        cuentaBancariaId: valores.cuentaBancariaId,
      };
    case "CHEQUE":
      return {
        bancoEmisor: valores.bancoEmisor,
        numeroCheque: valores.numeroCheque,
        cuentaBancariaId: valores.cuentaBancariaId,
      };
  }
}
