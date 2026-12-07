import { z } from "zod";

import type { DatosNuevos, FechaISO } from "@/nucleo/tipos";

import { ESTADOS_PROYECTO, fechasCoherentes, importesDeVenta } from "../dominio/reglas";
import type { Proyecto } from "../dominio/tipos";

const PATRON_FECHA = /^\d{4}-\d{2}-\d{2}$/;

function importe(nombre: string) {
  return z
    .number({ error: `Escribe ${nombre}; puede ser 0.` })
    .min(0, `${nombre[0].toUpperCase()}${nombre.slice(1)} no puede ser negativo.`);
}

/** Alta o edición de un proyecto. La clave no se captura: se asigna al crear. */
export const esquemaProyecto = z
  .object({
    nombre: z
      .string()
      .trim()
      .min(1, "Escribe el nombre del proyecto.")
      .max(120, "Usa un nombre de hasta 120 caracteres."),
    clienteId: z.string().min(1, "Elige el cliente."),
    responsableId: z.string().min(1, "Elige al responsable."),
    estado: z.enum(ESTADOS_PROYECTO),
    fechaInicio: z.string().regex(PATRON_FECHA, "Elige la fecha de inicio."),
    fechaFinEstimada: z
      .string()
      .refine(
        (fecha) => fecha === "" || PATRON_FECHA.test(fecha),
        "Elige una fecha válida o déjala vacía.",
      ),
    ubicacion: z.string().trim().max(120, "Usa una ubicación de hasta 120 caracteres."),
    descripcion: z
      .string()
      .trim()
      .max(500, "Usa una descripción de hasta 500 caracteres."),
    subtotalVenta: importe("el valor de venta sin IVA"),
    presupuesto: z.object({
      MATERIALES: importe("el presupuesto de materiales"),
      MANO_DE_OBRA: importe("el presupuesto de mano de obra"),
      OTROS: importe("el presupuesto de otros gastos"),
    }),
  })
  .superRefine((valores, contexto) => {
    const fin = valores.fechaFinEstimada === "" ? undefined : valores.fechaFinEstimada;
    if (
      PATRON_FECHA.test(valores.fechaInicio) &&
      !fechasCoherentes(valores.fechaInicio, fin)
    ) {
      contexto.addIssue({
        code: "custom",
        path: ["fechaFinEstimada"],
        message: "El fin estimado no puede ser anterior al inicio.",
      });
    }
  });

export type ProyectoFormulario = z.infer<typeof esquemaProyecto>;

/** Valores de un alta: en planeación, con inicio hoy y sin importes. */
export function proyectoVacio(hoy: FechaISO): ProyectoFormulario {
  return {
    nombre: "",
    clienteId: "",
    responsableId: "",
    estado: "PLANEACION",
    fechaInicio: hoy,
    fechaFinEstimada: "",
    ubicacion: "",
    descripcion: "",
    subtotalVenta: 0,
    presupuesto: { MATERIALES: 0, MANO_DE_OBRA: 0, OTROS: 0 },
  };
}

/** Valores del formulario para editar un proyecto existente. */
export function formularioDeProyecto(proyecto: Proyecto): ProyectoFormulario {
  return {
    nombre: proyecto.nombre,
    clienteId: proyecto.clienteId,
    responsableId: proyecto.responsableId,
    estado: proyecto.estado,
    fechaInicio: proyecto.fechaInicio,
    fechaFinEstimada: proyecto.fechaFinEstimada ?? "",
    ubicacion: proyecto.ubicacion ?? "",
    descripcion: proyecto.descripcion ?? "",
    subtotalVenta: proyecto.subtotalVenta,
    presupuesto: { ...proyecto.presupuesto },
  };
}

function opcional(texto: string): string | undefined {
  return texto === "" ? undefined : texto;
}

/** Datos del proyecto a partir del formulario validado, con IVA y total de la venta calculados. */
export function datosDeProyecto(
  valores: ProyectoFormulario,
): Omit<DatosNuevos<Proyecto>, "clave" | "sucursalId"> {
  return {
    nombre: valores.nombre,
    clienteId: valores.clienteId,
    responsableId: valores.responsableId,
    estado: valores.estado,
    fechaInicio: valores.fechaInicio,
    fechaFinEstimada: opcional(valores.fechaFinEstimada),
    ubicacion: opcional(valores.ubicacion),
    descripcion: opcional(valores.descripcion),
    ...importesDeVenta(valores.subtotalVenta),
    presupuesto: { ...valores.presupuesto },
  };
}
