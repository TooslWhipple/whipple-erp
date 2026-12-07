import { z } from "zod";

import { normalizarRfc } from "@/nucleo/rfc";
import type { DatosNuevos } from "@/nucleo/tipos";

import { campoCorreo, campoDiasCredito, campoRfc, opcional } from "../clientes/esquemas";
import { PARTIDAS_OBRA } from "../dominio/reglas";
import type { Proveedor } from "../dominio/tipos";

/**
 * Alta o edición de un proveedor. El RFC no puede repetirse en `padron` (salvo
 * el del propio proveedor al editarlo); un contratista lleva al menos una
 * partida de obra, y uno que no lo es se guarda sin partidas.
 */
export function esquemaProveedor(
  padron: readonly { id: string; rfc: string }[],
  idPropio?: string,
) {
  return z
    .object({
      nombre: z
        .string()
        .trim()
        .min(1, "Escribe el nombre o la razón social.")
        .max(120, "Usa un nombre de hasta 120 caracteres."),
      rfc: campoRfc(padron, idPropio, "Ya hay un proveedor con ese RFC."),
      correo: campoCorreo,
      telefono: z.string().trim().max(30, "Usa un teléfono de hasta 30 caracteres."),
      contacto: z.string().trim().max(80, "Usa un nombre de hasta 80 caracteres."),
      diasCredito: campoDiasCredito,
      banco: z.string().trim().max(40, "Usa un nombre de banco de hasta 40 caracteres."),
      cuentaBancaria: z
        .string()
        .transform((cuenta) => cuenta.replace(/\s/g, ""))
        .refine(
          (cuenta) => cuenta === "" || /^\d{18}$/.test(cuenta),
          "La cuenta CLABE lleva 18 dígitos, sin letras.",
        ),
      esContratista: z.boolean(),
      partidasObra: z.array(z.enum(PARTIDAS_OBRA)),
      notas: z.string().trim().max(500, "Usa notas de hasta 500 caracteres."),
    })
    .superRefine((valores, contexto) => {
      if (valores.esContratista && valores.partidasObra.length === 0) {
        contexto.addIssue({
          code: "custom",
          path: ["partidasObra"],
          message: "Elige al menos una partida de obra que atiende.",
        });
      }
      if (valores.cuentaBancaria !== "" && valores.banco === "") {
        contexto.addIssue({
          code: "custom",
          path: ["banco"],
          message: "Escribe el banco de la cuenta CLABE.",
        });
      }
    })
    .transform((valores) =>
      valores.esContratista ? valores : { ...valores, partidasObra: [] },
    );
}

type EsquemaProveedor = ReturnType<typeof esquemaProveedor>;
export type ProveedorFormulario = z.input<EsquemaProveedor>;
export type ProveedorValidado = z.output<EsquemaProveedor>;

export const PROVEEDOR_VACIO: ProveedorFormulario = {
  nombre: "",
  rfc: "",
  correo: "",
  telefono: "",
  contacto: "",
  diasCredito: 30,
  banco: "",
  cuentaBancaria: "",
  esContratista: false,
  partidasObra: [],
  notas: "",
};

/** Valores del formulario para editar un proveedor existente. */
export function formularioDeProveedor(proveedor: Proveedor): ProveedorFormulario {
  return {
    nombre: proveedor.nombre,
    rfc: proveedor.rfc,
    correo: proveedor.correo ?? "",
    telefono: proveedor.telefono ?? "",
    contacto: proveedor.contacto ?? "",
    diasCredito: proveedor.diasCredito,
    banco: proveedor.banco ?? "",
    cuentaBancaria: proveedor.cuentaBancaria ?? "",
    esContratista: proveedor.esContratista,
    partidasObra: [...proveedor.partidasObra],
    notas: proveedor.notas ?? "",
  };
}

/** Datos del proveedor a partir del formulario validado, con el RFC normalizado. */
export function datosDeProveedor(
  valores: ProveedorValidado,
): Omit<DatosNuevos<Proveedor>, "activo"> {
  return {
    nombre: valores.nombre,
    rfc: normalizarRfc(valores.rfc),
    correo: opcional(valores.correo),
    telefono: opcional(valores.telefono),
    contacto: opcional(valores.contacto),
    diasCredito: valores.diasCredito,
    banco: opcional(valores.banco),
    cuentaBancaria: opcional(valores.cuentaBancaria),
    esContratista: valores.esContratista,
    partidasObra: valores.partidasObra,
    notas: opcional(valores.notas),
  };
}
