import { z } from "zod";

import type { ArchivoAdjunto } from "@/nucleo/archivos";
import type { FechaISO } from "@/nucleo/tipos";

import type { EntradaDeContratoDeOficina, EntradaDeEspacio } from "../datos/servicios";
import {
  DEPOSITO_MAXIMO_MESES,
  MENSAJE_DEPOSITO,
  MENSAJE_PLAZO,
  PLAZO_MAXIMO_MESES,
  PLAZO_MINIMO_MESES,
  TIPOS_DE_ESPACIO,
} from "../dominio/oficinas";
import type { Espacio } from "../dominio/tipos";

/*
 * Formularios de la pantalla de alta (decisiones 6 y 7 del sub-plan 12b). El
 * borrador exige solo sede, piso, lugar y nombre; lo que pide publicar (con
 * capacidad, superficie, tarifa y foto) lo dice `problemasDePublicacion`, la
 * misma regla del servicio, sobre `entradaDeEspacio`.
 */

export const esquemaEspacio = z.object({
  sedeId: z.string().min(1, "Elige la sede."),
  pisoId: z.string().min(1, "Elige el piso."),
  lugarId: z.string().min(1, "Elige un lugar libre del plano."),
  tipo: z.enum(TIPOS_DE_ESPACIO),
  nombre: z
    .string()
    .trim()
    .min(1, "Escribe el nombre o número del espacio.")
    .max(60, "Usa hasta 60 caracteres."),
  capacidad: z
    .number({ error: "Escribe la capacidad; puede ser 0 en un borrador." })
    .int("La capacidad es un número entero de personas.")
    .min(0, "La capacidad no puede ser negativa."),
  superficieM2: z
    .number({ error: "Escribe la superficie; puede ser 0 en un borrador." })
    .min(0, "La superficie no puede ser negativa."),
  servicios: z.array(z.string()),
  enDisponibilidad: z.boolean(),
  enLinkProspectos: z.boolean(),
  reservableEnApp: z.boolean(),
});

export type EspacioFormulario = z.infer<typeof esquemaEspacio>;

export const ESPACIO_VACIO: EspacioFormulario = {
  sedeId: "",
  pisoId: "",
  lugarId: "",
  tipo: "OFICINA_PRIVADA",
  nombre: "",
  capacidad: 0,
  superficieM2: 0,
  servicios: [],
  enDisponibilidad: true,
  enLinkProspectos: true,
  reservableEnApp: false,
};

/** Los valores del formulario de un espacio guardado. */
export function valoresDeEspacio(espacio: Espacio): EspacioFormulario {
  return {
    sedeId: espacio.sedeId,
    pisoId: espacio.pisoId,
    lugarId: espacio.lugarId,
    tipo: espacio.tipo,
    nombre: espacio.nombre,
    capacidad: espacio.capacidad,
    superficieM2: espacio.superficieM2,
    servicios: [...espacio.servicios],
    ...espacio.publicacion,
  };
}

/** La entrada de `guardarEspacio`: los valores del formulario y las fotos subidas. */
export function entradaDeEspacio(
  valores: EspacioFormulario,
  fotos: readonly ArchivoAdjunto[],
): EntradaDeEspacio {
  const { enDisponibilidad, enLinkProspectos, reservableEnApp, ...datos } = valores;
  return {
    ...datos,
    fotos: [...fotos],
    publicacion: { enDisponibilidad, enLinkProspectos, reservableEnApp },
  };
}

/** «Generar contrato»: cliente, inicio desde hoy, plazo de 6 a 36 meses y depósito. */
export function esquemaContrato(hoy: FechaISO) {
  return z.object({
    clienteId: z.string().min(1, "Elige el cliente."),
    inicio: z
      .string()
      .min(1, "Elige la fecha de inicio.")
      .refine((fecha) => fecha >= hoy, "El contrato no puede empezar antes de hoy."),
    plazoMeses: z
      .number({ error: "Escribe el plazo en meses." })
      .int(MENSAJE_PLAZO)
      .min(PLAZO_MINIMO_MESES, MENSAJE_PLAZO)
      .max(PLAZO_MAXIMO_MESES, MENSAJE_PLAZO),
    depositoMeses: z
      .number({ error: "Escribe el depósito en meses; puede ser 0." })
      .int(MENSAJE_DEPOSITO)
      .min(0, MENSAJE_DEPOSITO)
      .max(DEPOSITO_MAXIMO_MESES, MENSAJE_DEPOSITO),
  });
}

export type ContratoFormulario = z.infer<ReturnType<typeof esquemaContrato>>;

/** Plazo y depósito por omisión de un contrato nuevo. */
export function contratoVacio(hoy: FechaISO): ContratoFormulario {
  return { clienteId: "", inicio: hoy, plazoMeses: 12, depositoMeses: 1 };
}

export function entradaDeContrato(
  espacioId: string,
  valores: ContratoFormulario,
): EntradaDeContratoDeOficina {
  return { espacioId, ...valores };
}
