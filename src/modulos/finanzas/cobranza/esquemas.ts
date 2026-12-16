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

export const COBRO_VACIO: CobroFormulario = {
  clienteId: "",
  cuentaId: "",
  forma: "EFECTIVO",
  monto: undefined,
  montoRecibido: undefined,
  claveRastreo: "",
  ultimosCuatro: "",
  autorizacion: "",
  bancoEmisor: "",
  numeroCheque: "",
  cuentaBancariaId: "",
};

export function datosDeFormulario(valores: CobroFormulario): DatosDeCobro {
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
