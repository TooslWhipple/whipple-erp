import { z } from "zod";

import type { FechaISO } from "@/nucleo/tipos";

import { campoFechaOpcional, opcional } from "../comun/esquemas";
import type { DatosRegistroFactura } from "../datos/servicios-buzon";

/** Registro de una factura: categoría, proyecto opcional y vencimiento (no antes de la factura). */
export function esquemaRegistro(fechaFactura: FechaISO) {
  return z.object({
    categoriaId: z.string(),
    proyectoId: z.string(),
    fechaVencimiento: campoFechaOpcional.refine(
      (fecha) => fecha === "" || fecha >= fechaFactura,
      "El vencimiento no puede ser anterior a la fecha de la factura.",
    ),
  });
}

export type RegistroFormulario = z.input<ReturnType<typeof esquemaRegistro>>;

export function registroVacio(
  vencimiento: FechaISO | undefined,
  categoriaId?: string,
): RegistroFormulario {
  return {
    categoriaId: categoriaId ?? "",
    proyectoId: "",
    fechaVencimiento: vencimiento ?? "",
  };
}

export function datosDeRegistro(valores: RegistroFormulario): DatosRegistroFactura {
  return {
    categoriaId: opcional(valores.categoriaId),
    proyectoId: opcional(valores.proyectoId),
    fechaVencimiento: opcional(valores.fechaVencimiento),
  };
}
