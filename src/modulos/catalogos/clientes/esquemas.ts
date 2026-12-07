import { z } from "zod";

import { esRfcValido, normalizarRfc, tipoPersonaDeRfc } from "@/nucleo/rfc";
import type { DatosNuevos } from "@/nucleo/tipos";

import { rfcEnUso } from "../dominio/reglas";
import type { Cliente } from "../dominio/tipos";

/** Valor del selector de vendedor cuando el cliente no tiene uno asignado. */
export const SIN_VENDEDOR = "sin-vendedor";

export const MENSAJE_RFC_INVALIDO =
  "El RFC no tiene un formato válido: 3 o 4 letras, la fecha AAMMDD y la homoclave.";

const MENSAJE_DIAS_CREDITO = "Los días de crédito van de 0 a 180.";

/*
 * Campos que comparten clientes y proveedores: el RFC (con formato y sin
 * repetirse en su padrón), el correo opcional y los días de crédito.
 */

/** RFC con formato válido que no usa otro registro de `padron` (salvo `idPropio`). */
export function campoRfc(
  padron: readonly { id: string; rfc: string }[],
  idPropio: string | undefined,
  mensajeRepetido: string,
) {
  return z
    .string()
    .trim()
    .min(1, { error: "Escribe el RFC.", abort: true })
    .refine(esRfcValido, { error: MENSAJE_RFC_INVALIDO, abort: true })
    .refine((rfc) => !rfcEnUso(rfc, padron, idPropio), mensajeRepetido);
}

/** Correo opcional: vacío o con formato válido. */
export const campoCorreo = z
  .string()
  .trim()
  .pipe(
    z.union([
      z.literal(""),
      z.email("Escribe un correo válido, por ejemplo nombre@empresa.com."),
    ]),
  );

/** Días de crédito, enteros de 0 a 180. */
export const campoDiasCredito = z
  .number({ error: "Escribe los días de crédito; 0 es de contado." })
  .int("Usa días completos, sin decimales.")
  .min(0, MENSAJE_DIAS_CREDITO)
  .max(180, MENSAJE_DIAS_CREDITO);

/**
 * Alta o edición de un cliente. `padron` son los clientes registrados; el RFC
 * no puede repetirse, salvo el del propio cliente (`idPropio`) al editarlo.
 */
export function esquemaCliente(
  padron: readonly { id: string; rfc: string }[],
  idPropio?: string,
) {
  return z.object({
    nombre: z
      .string()
      .trim()
      .min(1, "Escribe el nombre o la razón social.")
      .max(120, "Usa un nombre de hasta 120 caracteres."),
    rfc: campoRfc(padron, idPropio, "Ya hay un cliente con ese RFC."),
    correo: campoCorreo,
    telefono: z.string().trim().max(30, "Usa un teléfono de hasta 30 caracteres."),
    contacto: z.string().trim().max(80, "Usa un nombre de hasta 80 caracteres."),
    diasCredito: campoDiasCredito,
    vendedorId: z.string(),
    notas: z.string().trim().max(500, "Usa notas de hasta 500 caracteres."),
  });
}

export type ClienteFormulario = z.infer<ReturnType<typeof esquemaCliente>>;

export const CLIENTE_VACIO: ClienteFormulario = {
  nombre: "",
  rfc: "",
  correo: "",
  telefono: "",
  contacto: "",
  diasCredito: 30,
  vendedorId: SIN_VENDEDOR,
  notas: "",
};

/** Valores del formulario para editar un cliente existente. */
export function formularioDeCliente(cliente: Cliente): ClienteFormulario {
  return {
    nombre: cliente.nombre,
    rfc: cliente.rfc,
    correo: cliente.correo ?? "",
    telefono: cliente.telefono ?? "",
    contacto: cliente.contacto ?? "",
    diasCredito: cliente.diasCredito,
    vendedorId: cliente.vendedorId ?? SIN_VENDEDOR,
    notas: cliente.notas ?? "",
  };
}

/** Texto opcional: vacío se guarda como ausente. */
export function opcional(texto: string): string | undefined {
  return texto === "" ? undefined : texto;
}

/** Datos del cliente a partir del formulario validado: RFC normalizado y tipo de persona deducido. */
export function datosDeCliente(
  valores: ClienteFormulario,
): Omit<DatosNuevos<Cliente>, "activo"> {
  const rfc = normalizarRfc(valores.rfc);
  return {
    nombre: valores.nombre,
    rfc,
    tipoPersona: tipoPersonaDeRfc(rfc),
    correo: opcional(valores.correo),
    telefono: opcional(valores.telefono),
    contacto: opcional(valores.contacto),
    diasCredito: valores.diasCredito,
    vendedorId: valores.vendedorId === SIN_VENDEDOR ? undefined : valores.vendedorId,
    notas: opcional(valores.notas),
  };
}
