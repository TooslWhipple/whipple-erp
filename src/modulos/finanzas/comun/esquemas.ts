import { z } from "zod";

import { redondearCentavos } from "@/nucleo/dinero";
import { formatMoneda } from "@/nucleo/formato";
import type { FechaISO, Moneda } from "@/nucleo/tipos";

import { METODOS_PAGO, editaImportes } from "../dominio/cuentas";
import type { CuentaBase, MetodoPago } from "../dominio/tipos";
import type { CambiosCuenta } from "../datos/servicios";
import { ivaSegunModo, modoIvaDeCuenta } from "./iva";

const PATRON_FECHA = /^\d{4}-\d{2}-\d{2}$/;

const MONEDAS = ["MXN", "USD"] as const;

export function campoFecha(mensaje: string) {
  return z.string().regex(PATRON_FECHA, mensaje);
}

export const campoFechaOpcional = z
  .string()
  .refine(
    (fecha) => fecha === "" || PATRON_FECHA.test(fecha),
    "Elige una fecha válida o déjala vacía.",
  );

export function opcional(texto: string): string | undefined {
  return texto === "" ? undefined : texto;
}

/** Campos del alta y edición de una cuenta, comunes a cobrar y pagar. */
export const camposCuenta = {
  folio: z
    .string()
    .trim()
    .min(1, "Escribe el folio de la factura.")
    .max(40, "Usa un folio de hasta 40 caracteres."),
  descripcion: z
    .string()
    .trim()
    .min(1, "Escribe qué ampara la cuenta.")
    .max(200, "Usa una descripción de hasta 200 caracteres."),
  fechaEmision: campoFecha("Elige la fecha de emisión."),
  fechaVencimiento: campoFechaOpcional,
  moneda: z.enum(MONEDAS),
  subtotal: z
    .number({ error: "Escribe el subtotal." })
    .min(0.01, "El subtotal debe ser mayor que cero."),
  modoIva: z.string(),
  ivaMonto: z
    .number({ error: "Escribe el monto del IVA; puede ser 0." })
    .min(0, "El IVA no puede ser negativo."),
  proyectoId: z.string(),
  categoriaId: z.string(),
  notas: z.string().trim().max(500, "Usa notas de hasta 500 caracteres."),
};

/** Lo que valen en común los formularios de cuenta, para las funciones compartidas. */
export interface ValoresCuenta {
  folio: string;
  descripcion: string;
  fechaEmision: FechaISO;
  fechaVencimiento: string;
  moneda: Moneda;
  subtotal: number;
  modoIva: string;
  ivaMonto: number;
  proyectoId: string;
  categoriaId: string;
  notas: string;
}

/** El vencimiento no puede quedar antes de la emisión. */
export function validarFechasCuenta(
  valores: ValoresCuenta,
  contexto: z.RefinementCtx,
): void {
  if (
    valores.fechaVencimiento !== "" &&
    PATRON_FECHA.test(valores.fechaEmision) &&
    valores.fechaVencimiento < valores.fechaEmision
  ) {
    contexto.addIssue({
      code: "custom",
      path: ["fechaVencimiento"],
      message: "El vencimiento no puede ser anterior a la emisión.",
    });
  }
}

/** Valores de un alta: emisión hoy, en pesos y con 16% de IVA. */
export function valoresCuentaVacia(hoy: FechaISO, modoIva: string): ValoresCuenta {
  return {
    folio: "",
    descripcion: "",
    fechaEmision: hoy,
    fechaVencimiento: "",
    moneda: "MXN",
    subtotal: Number.NaN,
    modoIva,
    ivaMonto: 0,
    proyectoId: "",
    categoriaId: "",
    notas: "",
  };
}

/** Valores para editar una cuenta: el modo de IVA se deduce del monto guardado. */
export function valoresDeCuenta(cuenta: CuentaBase): ValoresCuenta {
  return {
    folio: cuenta.folio,
    descripcion: cuenta.descripcion,
    fechaEmision: cuenta.fechaEmision,
    fechaVencimiento: cuenta.fechaVencimiento ?? "",
    moneda: cuenta.moneda,
    subtotal: cuenta.subtotal,
    modoIva: modoIvaDeCuenta(cuenta.subtotal, cuenta.iva),
    ivaMonto: cuenta.iva,
    proyectoId: cuenta.proyectoId ?? "",
    categoriaId: cuenta.categoriaId ?? "",
    notas: cuenta.notas ?? "",
  };
}

/** Datos de alta comunes: IVA como monto y vacíos como ausentes. */
export function entradaDeValores(valores: ValoresCuenta) {
  return {
    folio: valores.folio,
    descripcion: valores.descripcion,
    fechaEmision: valores.fechaEmision,
    fechaVencimiento: opcional(valores.fechaVencimiento),
    moneda: valores.moneda,
    subtotal: valores.subtotal,
    iva: ivaSegunModo(valores.subtotal, valores.modoIva, valores.ivaMonto),
    proyectoId: opcional(valores.proyectoId),
    categoriaId: opcional(valores.categoriaId),
    notas: opcional(valores.notas),
    origen: "MANUAL" as const,
  };
}

/** ¿Qué se edita de la cuenta? (decisión 13) */
export interface EdicionPermitida {
  /** Importes, tercero, folio, moneda y emisión: solo en las manuales. */
  datosFiscales: boolean;
  /** La moneda, además, no cambia si ya hay pagos (decisión 18). */
  moneda: boolean;
  /** El proyecto: en las manuales y en las del buzón. */
  proyecto: boolean;
}

export function edicionPermitida(cuenta: CuentaBase | undefined): EdicionPermitida {
  if (!cuenta) {
    return { datosFiscales: true, moneda: true, proyecto: true };
  }
  const fiscales = editaImportes(cuenta.origen);
  return {
    datosFiscales: fiscales,
    moneda: fiscales && cuenta.pagado === 0,
    proyecto: fiscales || cuenta.origen === "BUZON_SAT",
  };
}

/** Cambios de una edición: solo lo que la cuenta permite cambiar, con el IVA como monto. */
export function cambiosDeValores(
  valores: ValoresCuenta,
  cuenta: CuentaBase,
): CambiosCuenta {
  const permitida = edicionPermitida(cuenta);
  return {
    descripcion: valores.descripcion,
    fechaVencimiento: opcional(valores.fechaVencimiento),
    categoriaId: opcional(valores.categoriaId),
    notas: opcional(valores.notas),
    ...(permitida.proyecto ? { proyectoId: opcional(valores.proyectoId) } : {}),
    ...(permitida.datosFiscales
      ? {
          folio: valores.folio,
          fechaEmision: valores.fechaEmision,
          subtotal: valores.subtotal,
          iva: ivaSegunModo(valores.subtotal, valores.modoIva, valores.ivaMonto),
        }
      : {}),
    ...(permitida.moneda ? { moneda: valores.moneda } : {}),
  };
}

/* ------------------------------------------------------------------ pagos */

/**
 * Cobro o pago de una cuenta: el monto no pasa del saldo, la fecha no es
 * futura ni anterior a la emisión, y la referencia es obligatoria si se pide.
 */
export function esquemaPago(opciones: {
  saldo: number;
  moneda: Moneda;
  fechaEmision: FechaISO;
  hoy: FechaISO;
  referenciaObligatoria: boolean;
}) {
  const referencia = z
    .string()
    .trim()
    .max(60, "Usa una referencia de hasta 60 caracteres.");
  return z.object({
    monto: z
      .number({ error: "Escribe el monto." })
      .min(0.01, "El monto debe ser mayor que cero.")
      .refine(
        (monto) => redondearCentavos(monto) <= redondearCentavos(opciones.saldo),
        `El monto pasa del saldo de la cuenta (${formatMoneda(opciones.saldo, opciones.moneda)}).`,
      ),
    fecha: campoFecha("Elige la fecha.")
      .refine((fecha) => fecha <= opciones.hoy, "La fecha no puede ser futura.")
      .refine(
        (fecha) => fecha >= opciones.fechaEmision,
        "La fecha no puede ser anterior a la emisión de la cuenta.",
      ),
    metodo: z.enum(METODOS_PAGO),
    referencia: opciones.referenciaObligatoria
      ? referencia.min(
          1,
          "Escribe la referencia del pago (folio SPEI, número de cheque…).",
        )
      : referencia,
    cuentaBancariaId: z.string(),
    notas: z.string().trim().max(300, "Usa notas de hasta 300 caracteres."),
  });
}

export type PagoFormulario = z.input<ReturnType<typeof esquemaPago>>;

export function pagoVacio(
  saldo: number,
  hoy: FechaISO,
  cuentaBancariaId: string,
): PagoFormulario {
  const metodo: MetodoPago = "TRANSFERENCIA";
  return {
    monto: saldo,
    fecha: hoy,
    metodo,
    referencia: "",
    cuentaBancariaId,
    notas: "",
  };
}
