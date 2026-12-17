import { z } from "zod";

import { sumarDias } from "@/nucleo/fechas";
import type { FechaISO } from "@/nucleo/tipos";

import type { EntradaEmbarque } from "../datos/servicios";
import {
  NAVIERAS,
  PUERTOS_DE_DESTINO,
  PUERTOS_DE_ORIGEN,
  TIPOS_DE_CONTENEDOR,
} from "../dominio/catalogos";
import { validarEmbarque } from "../dominio/embarques";
import type { Contenedor, Embarque } from "../dominio/tipos";

/** Valor del selector de orden sin orden ligada. */
export const SIN_ORDEN = "";

/** Días que se proponen entre la ETD y la ETA de un embarque nuevo. */
const DIAS_DE_TRAVESIA_PROPUESTOS = 30;

/**
 * Captura de un embarque (decisión 4): naviera y puertos de las listas
 * fijas; contenedores, booking, BL y fechas, con las reglas de
 * `validarEmbarque` (una sola fuente).
 */
export const esquemaEmbarque = z
  .object({
    ordenCompraId: z.string(),
    proveedor: z
      .string()
      .trim()
      .min(1, "Escribe el proveedor.")
      .max(120, "Hasta 120 caracteres."),
    mercancia: z
      .string()
      .trim()
      .min(1, "Describe la mercancía.")
      .max(160, "Hasta 160 caracteres."),
    naviera: z
      .string()
      .refine(
        (v) => NAVIERAS.some((n) => n.nombre === v),
        "Elige una naviera de la lista.",
      ),
    puertoOrigen: z
      .string()
      .refine((v) => PUERTOS_DE_ORIGEN.includes(v), "Elige el puerto de origen."),
    puertoDestino: z
      .string()
      .refine((v) => PUERTOS_DE_DESTINO.includes(v), "Elige el puerto de destino."),
    booking: z.string().max(40, "Hasta 40 caracteres."),
    bl: z.string().max(40, "Hasta 40 caracteres."),
    etd: z.iso.date("Elige la ETD."),
    eta: z.iso.date("Elige la ETA."),
    contenedores: z.array(
      z.object({
        numero: z.string().max(20, "Hasta 20 caracteres."),
        tipo: z.enum(TIPOS_DE_CONTENEDOR),
      }),
    ),
  })
  .superRefine((valores, ctx) => {
    const error = validarEmbarque(valores);
    if (!error) return;
    ctx.addIssue({
      code: "custom",
      message: error.motivo,
      path:
        error.indice === undefined
          ? [error.campo]
          : [error.campo, error.indice, "numero"],
    });
  });

export type EmbarqueFormulario = z.infer<typeof esquemaEmbarque>;

export const CONTENEDOR_VACIO: Contenedor = { numero: "", tipo: "40HC" };

export function formularioDeEmbarque(
  embarque: Embarque | undefined,
  hoy: FechaISO,
): EmbarqueFormulario {
  if (embarque) {
    return {
      ordenCompraId: embarque.ordenCompraId ?? SIN_ORDEN,
      proveedor: embarque.proveedor,
      mercancia: embarque.mercancia,
      naviera: embarque.naviera,
      puertoOrigen: embarque.puertoOrigen,
      puertoDestino: embarque.puertoDestino,
      booking: embarque.booking,
      bl: embarque.bl,
      etd: embarque.etd,
      eta: embarque.eta,
      contenedores: embarque.contenedores.map((c) => ({ ...c })),
    };
  }
  return {
    ordenCompraId: SIN_ORDEN,
    proveedor: "",
    mercancia: "",
    naviera: "",
    puertoOrigen: "",
    puertoDestino: "",
    booking: "",
    bl: "",
    etd: hoy,
    eta: sumarDias(hoy, DIAS_DE_TRAVESIA_PROPUESTOS),
    contenedores: [{ ...CONTENEDOR_VACIO }],
  };
}

export function entradaDeFormulario(valores: EmbarqueFormulario): EntradaEmbarque {
  return {
    proveedor: valores.proveedor,
    mercancia: valores.mercancia,
    naviera: valores.naviera,
    booking: valores.booking,
    bl: valores.bl,
    puertoOrigen: valores.puertoOrigen,
    puertoDestino: valores.puertoDestino,
    etd: valores.etd,
    eta: valores.eta,
    contenedores: valores.contenedores,
    ordenCompraId: valores.ordenCompraId || undefined,
  };
}
