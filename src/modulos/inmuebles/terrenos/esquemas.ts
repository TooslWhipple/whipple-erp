import { z } from "zod";

import type { FechaISO } from "@/nucleo/tipos";

import type { EntradaDesarrollo } from "./datos/servicios";
import {
  MAXIMO_LOTES_POR_MANZANA,
  MAXIMO_MANZANAS,
  USOS_LOTE,
  type ParametrosLotificacion,
} from "./dominio/lotes";
import type { Desarrollo, Lote } from "./dominio/tipos";

/** Valor del selector de proyecto cuando el desarrollo no se liga a ninguno. */
export const SIN_PROYECTO = "";

export const esquemaDesarrollo = z
  .object({
    nombre: z
      .string()
      .trim()
      .min(1, "Escribe el nombre.")
      .max(80, "Usa hasta 80 caracteres."),
    ciudad: z
      .string()
      .trim()
      .min(1, "Escribe la ciudad.")
      .max(60, "Usa hasta 60 caracteres."),
    inicio: z.string().min(1, "Elige el inicio."),
    fechaObjetivo: z.string().min(1, "Elige la fecha objetivo."),
    responsableId: z.string().min(1, "Elige el responsable."),
    areaM2: z
      .number({ error: "Escribe el área en m²." })
      .positive("El área debe ser mayor que cero."),
    costoAdquisicion: z
      .number({ error: "Escribe el costo de adquisición." })
      .min(0, "El costo no puede ser negativo."),
    proyectoId: z.string(),
  })
  .refine((v) => !v.inicio || !v.fechaObjetivo || v.fechaObjetivo > v.inicio, {
    path: ["fechaObjetivo"],
    message: "La fecha objetivo debe ser posterior al inicio.",
  });

export type DesarrolloFormulario = z.infer<typeof esquemaDesarrollo>;

export function desarrolloVacio(
  hoy: FechaISO,
  responsableId: string,
): DesarrolloFormulario {
  return {
    nombre: "",
    ciudad: "",
    inicio: hoy,
    fechaObjetivo: "",
    responsableId,
    areaM2: Number.NaN,
    costoAdquisicion: Number.NaN,
    proyectoId: SIN_PROYECTO,
  };
}

export function formularioDeDesarrollo(desarrollo: Desarrollo): DesarrolloFormulario {
  return {
    nombre: desarrollo.nombre,
    ciudad: desarrollo.ciudad,
    inicio: desarrollo.inicio,
    fechaObjetivo: desarrollo.fechaObjetivo,
    responsableId: desarrollo.responsableId,
    areaM2: desarrollo.areaM2,
    costoAdquisicion: desarrollo.costoAdquisicion,
    proyectoId: desarrollo.proyectoId ?? SIN_PROYECTO,
  };
}

export function entradaDeDesarrollo(valores: DesarrolloFormulario): EntradaDesarrollo {
  return {
    ...valores,
    proyectoId: valores.proyectoId === SIN_PROYECTO ? undefined : valores.proyectoId,
  };
}

const entero = (minimo: number, maximo: number, que: string) =>
  z
    .number({ error: `Escribe ${que}.` })
    .int(`${que} va de ${minimo} a ${maximo}.`)
    .min(minimo, `${que} va de ${minimo} a ${maximo}.`)
    .max(maximo, `${que} va de ${minimo} a ${maximo}.`);

/** Lotificar (decisión 16): hasta 20 manzanas por 20 lotes. */
export const esquemaLotificacion = z.object({
  manzanaInicial: z
    .number({ error: "Escribe la manzana inicial." })
    .int("La manzana inicial es un entero.")
    .min(1, "La manzana inicial empieza en 1."),
  manzanas: entero(1, MAXIMO_MANZANAS, "Las manzanas"),
  lotesPorManzana: entero(1, MAXIMO_LOTES_POR_MANZANA, "Los lotes por manzana"),
  superficieM2: z
    .number({ error: "Escribe la superficie." })
    .positive("La superficie debe ser mayor que cero."),
  uso: z.enum(USOS_LOTE),
  precio: z
    .number({ error: "Escribe el precio base." })
    .positive("El precio base debe ser mayor que cero."),
});

export type LotificacionFormulario = z.infer<typeof esquemaLotificacion>;

/** Lotificación por omisión: la manzana siguiente a la última del desarrollo. */
export function lotificacionVacia(
  lotesDelDesarrollo: readonly Lote[],
): ParametrosLotificacion {
  return {
    manzanaInicial: Math.max(0, ...lotesDelDesarrollo.map((l) => l.manzana)) + 1,
    manzanas: 1,
    lotesPorManzana: 12,
    superficieM2: 160,
    uso: "HABITACIONAL",
    precio: 800_000,
  };
}

export const esquemaApartado = z.object({
  clienteId: z.string().min(1, "Elige el cliente."),
  vendedorId: z.string().min(1, "Elige el vendedor."),
  apartadoHasta: z.string().min(1, "Elige hasta cuándo se aparta."),
});

export type ApartadoFormulario = z.infer<typeof esquemaApartado>;

export const esquemaHito = z.object({
  titulo: z
    .string()
    .trim()
    .min(1, "Escribe el hito.")
    .max(80, "Usa hasta 80 caracteres."),
  fecha: z.string().min(1, "Elige la fecha."),
});

export type HitoFormulario = z.infer<typeof esquemaHito>;
