import { redondearCentavos } from "@/nucleo/dinero";
import { formatMoneda } from "@/nucleo/formato";

import { ETIQUETA_METODO_PAGO } from "./cuentas";
import type { MetodoPago } from "./tipos";

/*
 * Cobranza multiforma (sub-plan 07, decisión 17; diseño propio, por validar
 * con Allan): cobro rápido en efectivo, transferencia, tarjeta o cheque, cada
 * forma con sus datos. Cada cobro es un pago con `registrarPago`; la
 * referencia lleva el detalle de la forma.
 */

export type FormaDeCobro = Extract<
  MetodoPago,
  "EFECTIVO" | "TRANSFERENCIA" | "TARJETA" | "CHEQUE"
>;

export const FORMAS_DE_COBRO: readonly FormaDeCobro[] = [
  "EFECTIVO",
  "TRANSFERENCIA",
  "TARJETA",
  "CHEQUE",
];

export const ETIQUETA_FORMA_DE_COBRO: Record<FormaDeCobro, string> = {
  EFECTIVO: ETIQUETA_METODO_PAGO.EFECTIVO,
  TRANSFERENCIA: ETIQUETA_METODO_PAGO.TRANSFERENCIA,
  TARJETA: ETIQUETA_METODO_PAGO.TARJETA,
  CHEQUE: ETIQUETA_METODO_PAGO.CHEQUE,
};

/** Lo que pide cada forma; lo que no aplica a la forma elegida se ignora. */
export interface DatosDeCobro {
  /** Efectivo: lo que entregó el cliente. */
  montoRecibido?: number;
  /** Transferencia: clave de rastreo del SPEI. */
  claveRastreo?: string;
  /** Tarjeta: últimos cuatro dígitos y autorización de la terminal. */
  ultimosCuatro?: string;
  autorizacion?: string;
  /** Cheque: banco emisor y número. */
  bancoEmisor?: string;
  numeroCheque?: string;
  /** Banco donde cae el dinero: todas menos efectivo. */
  cuentaBancariaId?: string;
}

export type Validacion = { valido: true } | { valido: false; motivo: string };

function lleno(texto: string | undefined): boolean {
  return (texto ?? "").trim().length > 0;
}

/**
 * Monto mayor a cero y a lo más el saldo; efectivo con lo recibido
 * suficiente; transferencia con clave de rastreo; tarjeta con cuatro dígitos
 * y autorización; cheque con banco emisor y número; banco de depósito para
 * todas menos efectivo.
 */
export function validarCobro(
  forma: FormaDeCobro,
  monto: number,
  saldo: number,
  datos: DatosDeCobro,
): Validacion {
  const importe = redondearCentavos(monto);
  if (!Number.isFinite(importe) || importe <= 0) {
    return { valido: false, motivo: "El monto debe ser mayor que cero." };
  }
  if (importe > redondearCentavos(saldo)) {
    return {
      valido: false,
      motivo: `El monto pasa del saldo de la cuenta (${formatMoneda(saldo)}).`,
    };
  }
  switch (forma) {
    case "EFECTIVO":
      if (
        datos.montoRecibido === undefined ||
        redondearCentavos(datos.montoRecibido) < importe
      ) {
        return { valido: false, motivo: "Lo recibido en efectivo no cubre el cobro." };
      }
      return { valido: true };
    case "TRANSFERENCIA":
      if (!lleno(datos.claveRastreo)) {
        return {
          valido: false,
          motivo: "Escribe la clave de rastreo de la transferencia.",
        };
      }
      break;
    case "TARJETA":
      if (!/^\d{4}$/.test(datos.ultimosCuatro ?? "")) {
        return {
          valido: false,
          motivo: "Escribe los últimos cuatro dígitos de la tarjeta.",
        };
      }
      if (!lleno(datos.autorizacion)) {
        return { valido: false, motivo: "Escribe el número de autorización." };
      }
      break;
    case "CHEQUE":
      if (!lleno(datos.bancoEmisor)) {
        return { valido: false, motivo: "Escribe el banco que emite el cheque." };
      }
      if (!lleno(datos.numeroCheque)) {
        return { valido: false, motivo: "Escribe el número del cheque." };
      }
      break;
  }
  if (!lleno(datos.cuentaBancariaId)) {
    return { valido: false, motivo: "Elige el banco donde se deposita." };
  }
  return { valido: true };
}

/** El cambio que se entrega en efectivo; nunca negativo. */
export function cambioDeEfectivo(monto: number, recibido: number): number {
  return Math.max(0, redondearCentavos(recibido - monto));
}

/** El texto que va en `Pago.referencia`. */
export function referenciaDeCobro(
  forma: FormaDeCobro,
  monto: number,
  datos: DatosDeCobro,
): string {
  switch (forma) {
    case "EFECTIVO": {
      const recibido = datos.montoRecibido ?? monto;
      return `Efectivo: recibido ${formatMoneda(recibido)}, cambio ${formatMoneda(cambioDeEfectivo(monto, recibido))}`;
    }
    case "TRANSFERENCIA":
      return `SPEI ${(datos.claveRastreo ?? "").trim()}`;
    case "TARJETA":
      return `Tarjeta terminación ${datos.ultimosCuatro ?? ""}, autorización ${(datos.autorizacion ?? "").trim()}`;
    case "CHEQUE":
      return `Cheque ${(datos.numeroCheque ?? "").trim()} de ${(datos.bancoEmisor ?? "").trim()}`;
  }
}

/** El método de pago de cada forma: se llaman igual. */
export function metodoDeForma(forma: FormaDeCobro): MetodoPago {
  return forma;
}
