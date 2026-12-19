import { z } from "zod";

import {
  ETAPAS_DE_PEDIDO,
  FUENTES_DE_AVISO,
  type AvisoDePedido,
} from "../dominio/pedidos";

/*
 * Formularios de Pedidos y backorder: un aviso del proveedor o de la
 * paquetería, y el cambio de la fecha comprometida (con motivo). Los campos
 * opcionales vacíos son `""` y salen como `undefined`.
 */

const PATRON_FECHA = /^\d{4}-\d{2}-\d{2}$/;

export const esquemaAviso = z.object({
  fuente: z.enum(FUENTES_DE_AVISO),
  texto: z
    .string()
    .trim()
    .min(1, "Escribe qué dice el aviso.")
    .max(300, "Hasta 300 caracteres."),
  etapa: z.union([z.literal(""), z.enum(ETAPAS_DE_PEDIDO)]),
  eta: z.union([
    z.literal(""),
    z.string().regex(PATRON_FECHA, "Elige una fecha válida."),
  ]),
});

export type AvisoFormulario = z.infer<typeof esquemaAviso>;

export const AVISO_INICIAL: AvisoFormulario = {
  fuente: "MANUAL",
  texto: "",
  etapa: "",
  eta: "",
};

/** El aviso que recibe el servicio. */
export function avisoDeFormulario(valores: AvisoFormulario): AvisoDePedido {
  return {
    fuente: valores.fuente,
    texto: valores.texto,
    ...(valores.etapa === "" ? {} : { etapa: valores.etapa }),
    ...(valores.eta === "" ? {} : { eta: valores.eta }),
  };
}

export const esquemaFechaComprometida = z.object({
  fecha: z.string().regex(PATRON_FECHA, "Elige la nueva fecha comprometida."),
  motivo: z
    .string()
    .trim()
    .min(1, "Escribe el motivo del cambio.")
    .max(300, "Hasta 300 caracteres."),
});

export type FechaComprometidaFormulario = z.infer<typeof esquemaFechaComprometida>;
