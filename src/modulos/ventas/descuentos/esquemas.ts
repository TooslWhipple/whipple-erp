import { z } from "zod";

import { esquemaNumeroCapturado } from "../comun/numeros";
import {
  MOTIVOS_DE_DESCUENTO,
  errorDeNotaDeDescuento,
  errorDePiezas,
  errorDePorcentajeEspecial,
  type EntradaDeDescuento,
  type MotivoDeDescuento,
} from "../dominio/descuentos";
import type { PartidaVenta } from "../dominio/tipos";

/*
 * Formulario de una solicitud de descuento (sub-plan 13 del catálogo 88). Las
 * reglas de piezas, porcentaje y nota son las del dominio; el esquema solo
 * las ubica en su campo.
 */

const MOTIVOS = MOTIVOS_DE_DESCUENTO.map((m) => m.valor) as [
  MotivoDeDescuento,
  ...MotivoDeDescuento[],
];

const esquemaPartida = z.object({
  indice: z.number().int(),
  incluida: z.boolean(),
  piezas: esquemaNumeroCapturado,
  porcentaje: esquemaNumeroCapturado,
});

type PartidaFormulario = z.infer<typeof esquemaPartida>;

/** El esquema depende de las partidas del pedido elegido: sus cantidades y descripciones. */
export function esquemaSolicitudDeDescuento(
  partidasDelPedido: readonly Pick<PartidaVenta, "cantidad" | "descripcion">[],
) {
  return z
    .object({
      pedidoId: z.string().min(1, "Elige el pedido abierto."),
      partidas: z.array(esquemaPartida),
      motivo: z.enum(MOTIVOS, { error: "Elige el motivo." }),
      nota: z.string().trim().max(300, "Usa una nota de hasta 300 caracteres."),
    })
    .superRefine((valores, ctx) => {
      const incluidas = valores.partidas.filter((p) => p.incluida);
      if (valores.pedidoId && incluidas.length === 0) {
        ctx.addIssue({
          code: "custom",
          path: ["partidas"],
          message: "Elige al menos una partida del pedido.",
        });
      }
      valores.partidas.forEach((partida, i) => {
        const delPedido = partidasDelPedido[partida.indice];
        if (!partida.incluida || !delPedido) return;
        const errorPiezas = errorDePiezas(partida.piezas, delPedido);
        if (errorPiezas) {
          ctx.addIssue({
            code: "custom",
            path: ["partidas", i, "piezas"],
            message: errorPiezas,
          });
        }
        const errorPorcentaje = errorDePorcentajeEspecial(partida.porcentaje);
        if (errorPorcentaje) {
          ctx.addIssue({
            code: "custom",
            path: ["partidas", i, "porcentaje"],
            message: errorPorcentaje,
          });
        }
      });
      const errorNota = errorDeNotaDeDescuento(valores.motivo, valores.nota);
      if (errorNota) ctx.addIssue({ code: "custom", path: ["nota"], message: errorNota });
    });
}

export type SolicitudFormulario = z.infer<ReturnType<typeof esquemaSolicitudDeDescuento>>;

export const SOLICITUD_VACIA: SolicitudFormulario = {
  pedidoId: "",
  partidas: [],
  motivo: "ULTIMA_PIEZA",
  nota: "",
};

/** Las partidas de un pedido recién elegido: ninguna incluida, una pieza y sin porcentaje. */
export function partidasDelFormulario(
  partidasDelPedido: readonly unknown[],
): PartidaFormulario[] {
  return partidasDelPedido.map((_, indice) => ({
    indice,
    incluida: false,
    piezas: 1,
    porcentaje: Number.NaN,
  }));
}

export function entradaDeSolicitud(
  valores: SolicitudFormulario,
): EntradaDeDescuento & { pedidoId: string } {
  const nota = valores.nota.trim();
  return {
    pedidoId: valores.pedidoId,
    partidas: valores.partidas
      .filter((p) => p.incluida)
      .map(({ indice, piezas, porcentaje }) => ({ indice, piezas, porcentaje })),
    motivo: valores.motivo,
    ...(nota ? { nota } : {}),
  };
}
