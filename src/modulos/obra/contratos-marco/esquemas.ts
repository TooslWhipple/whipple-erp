import { z } from "zod";

import type { Producto } from "@/modulos/catalogos";

import {
  errorDeClienteDeContrato,
  errorDeFinDeVigencia,
  errorDeInicioDeVigencia,
  errorDeMontoMaximo,
  errorDePartidasDeContrato,
  errorDeTituloDeContrato,
  type ContratoMarco,
  type EntradaContratoMarco,
} from "../dominio/contratos-marco";

/*
 * Formulario de un contrato marco (sub-plan 13b del catálogo 88). El esquema
 * valida la forma (tipos, fechas y partidas); las reglas son los predicados
 * por campo que compone `errorDeContrato`, ubicados en su campo (decisión 48).
 */

const MAXIMO_DE_NOTAS = 400;

/** Un importe capturado: vacío llega como `NaN` y lo juzga la regla del dominio. */
const importeCapturado = z.union([z.number(), z.nan()]);

export const esquemaContrato = z
  .object({
    clienteId: z.string(),
    titulo: z.string().max(160, "Usa un título de hasta 160 caracteres."),
    vigenciaInicio: z.string(),
    vigenciaFin: z.string(),
    montoMaximo: importeCapturado,
    notas: z
      .string()
      .max(MAXIMO_DE_NOTAS, `Usa notas de hasta ${MAXIMO_DE_NOTAS} caracteres.`),
    partidas: z.array(
      z.object({ productoId: z.string(), precioPactado: importeCapturado }),
    ),
  })
  .superRefine((valores, ctx) => {
    const errores: [keyof typeof valores, string | null][] = [
      ["clienteId", errorDeClienteDeContrato(valores.clienteId)],
      ["titulo", errorDeTituloDeContrato(valores.titulo)],
      ["vigenciaInicio", errorDeInicioDeVigencia(valores.vigenciaInicio)],
      ["vigenciaFin", errorDeFinDeVigencia(valores.vigenciaInicio, valores.vigenciaFin)],
      ["montoMaximo", errorDeMontoMaximo(valores.montoMaximo)],
      ["partidas", errorDePartidasDeContrato(valores.partidas)],
    ];
    for (const [campo, mensaje] of errores) {
      if (mensaje) ctx.addIssue({ code: "custom", path: [campo], message: mensaje });
    }
  });

export type ContratoFormulario = z.infer<typeof esquemaContrato>;

export const PARTIDA_DE_CONTRATO_VACIA: ContratoFormulario["partidas"][number] = {
  productoId: "",
  precioPactado: Number.NaN,
};

export function contratoVacio(hoy: string): ContratoFormulario {
  return {
    clienteId: "",
    titulo: "",
    vigenciaInicio: hoy,
    vigenciaFin: "",
    montoMaximo: Number.NaN,
    notas: "",
    partidas: [PARTIDA_DE_CONTRATO_VACIA],
  };
}

export function formularioDeContrato(contrato: ContratoMarco): ContratoFormulario {
  return {
    clienteId: contrato.clienteId,
    titulo: contrato.titulo,
    vigenciaInicio: contrato.vigenciaInicio,
    vigenciaFin: contrato.vigenciaFin,
    montoMaximo: contrato.montoMaximo,
    notas: contrato.notas ?? "",
    partidas: contrato.partidas.map((p) => ({
      productoId: p.productoId,
      precioPactado: p.precioPactado,
    })),
  };
}

/**
 * La entrada del servicio: descripción y unidad de cada partida salen del
 * catálogo, del que se eligió el producto.
 */
export function entradaDeContrato(
  valores: ContratoFormulario,
  productos: readonly Pick<Producto, "id" | "descripcion" | "unidad">[],
): EntradaContratoMarco {
  const notas = valores.notas.trim();
  return {
    clienteId: valores.clienteId,
    titulo: valores.titulo.trim(),
    vigenciaInicio: valores.vigenciaInicio,
    vigenciaFin: valores.vigenciaFin,
    montoMaximo: valores.montoMaximo,
    partidas: valores.partidas.flatMap((partida) => {
      const producto = productos.find((p) => p.id === partida.productoId);
      if (!producto) return [];
      return [
        {
          productoId: partida.productoId,
          descripcion: producto.descripcion,
          unidad: producto.unidad,
          precioPactado: partida.precioPactado,
        },
      ];
    }),
    ...(notas ? { notas } : {}),
  };
}
