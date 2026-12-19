import { z } from "zod";

import type { FechaISO } from "@/nucleo/tipos";

import { SALIDA_DE_VISITAS } from "../datos/demo";
import type { EntradaDeRuta } from "../datos/servicios";
import { esHoraValida } from "../dominio/horario";
import { validarParametros } from "../dominio/traslados";
import type { ParametrosDeTraslado, TipoDeRuta } from "../dominio/tipos";

const PATRON_FECHA = /^\d{4}-\d{2}-\d{2}$/;

/* ------------------------------------------------------------------ nueva ruta */

/** Nueva ruta: tipo, fecha, salida, unidad o vendedor y las paradas ya en orden. */
export const esquemaNuevaRuta = z
  .object({
    tipo: z.enum(["REPARTO", "VISITAS"]),
    fecha: z.string().regex(PATRON_FECHA, "Elige la fecha de la ruta."),
    salida: z.string().refine(esHoraValida, "Escribe la hora de salida (HH:MM)."),
    unidadId: z.string(),
    operadorId: z.string(),
    paradas: z
      .array(
        z.object({
          clienteId: z.string().min(1),
          pedidoId: z.string(),
          motivo: z.string().min(1),
        }),
      )
      .min(1, "Marca al menos una parada."),
  })
  .superRefine((valores, contexto) => {
    if (valores.tipo === "REPARTO" && valores.unidadId === "") {
      contexto.addIssue({
        code: "custom",
        path: ["unidadId"],
        message: "Elige la unidad de la ruta de reparto.",
      });
    }
    if (valores.tipo === "VISITAS" && valores.operadorId === "") {
      contexto.addIssue({
        code: "custom",
        path: ["operadorId"],
        message: "Elige al vendedor de la ruta de visitas.",
      });
    }
  });

export type NuevaRutaFormulario = z.infer<typeof esquemaNuevaRuta>;

/** Formulario vacío de una ruta del `tipo` dado, propuesta para `fecha`. */
export function nuevaRutaVacia(tipo: TipoDeRuta, fecha: FechaISO): NuevaRutaFormulario {
  return {
    tipo,
    fecha,
    salida: tipo === "REPARTO" ? "08:30" : SALIDA_DE_VISITAS,
    unidadId: "",
    operadorId: "",
    paradas: [],
  };
}

/** Del formulario a la entrada de `programarRuta`. */
export function entradaDeRuta(valores: NuevaRutaFormulario): EntradaDeRuta {
  const esReparto = valores.tipo === "REPARTO";
  return {
    tipo: valores.tipo,
    fecha: valores.fecha,
    salida: valores.salida,
    ...(esReparto ? { unidadId: valores.unidadId } : { operadorId: valores.operadorId }),
    paradas: valores.paradas.map((p) => ({
      clienteId: p.clienteId,
      motivo: p.motivo,
      ...(esReparto && p.pedidoId ? { pedidoId: p.pedidoId } : {}),
    })),
  };
}

/* ------------------------------------------------------------------ parámetros de traslado */

const campoPositivo = (mensaje: string) => z.number({ error: mensaje });

/** Parámetros de traslado: la regla de validez es la del dominio, sin repetirla. */
export const esquemaParametros = z
  .object({
    costoPorKm: campoPositivo("Escribe el costo por km."),
    rendimientoKmPorLitro: campoPositivo("Escribe el rendimiento en km por litro."),
    presupuestoGasolinaMes: campoPositivo("Escribe el presupuesto de gasolina del mes."),
    topeGasolinaMes: campoPositivo("Escribe el tope de gasolina del mes."),
  })
  .superRefine((valores, contexto) => {
    const error = validarParametros(valores);
    if (error) {
      contexto.addIssue({ code: "custom", path: [error.campo], message: error.motivo });
    }
  });

export type ParametrosFormulario = z.infer<typeof esquemaParametros>;

export function parametrosDelFormulario(
  parametros: ParametrosDeTraslado,
): ParametrosFormulario {
  return {
    costoPorKm: parametros.costoPorKm,
    rendimientoKmPorLitro: parametros.rendimientoKmPorLitro,
    presupuestoGasolinaMes: parametros.presupuestoGasolinaMes,
    topeGasolinaMes: parametros.topeGasolinaMes,
  };
}
