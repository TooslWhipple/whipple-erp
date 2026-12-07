import { z } from "zod";

import { PARTIDAS_OBRA, UNIDADES } from "@/modulos/catalogos";
import type { FechaISO } from "@/nucleo/tipos";

import {
  errorAdjudicacion,
  errorDescarte,
  errorFechasContrato,
  erroresCatalogo,
  erroresRespuesta,
  erroresRonda,
  tieneCatalogo,
  type EntradaRonda,
} from "../dominio/licitacion";
import type { ConceptoLicitacion, Licitacion, PrecioConcepto } from "../dominio/tipos";

/** Monto o precio tecleado ("1,250,000" o "$ 1250000"); vacío: sin capturar; ilegible: `NaN`. */
export function montoDeTexto(texto: string): number | undefined {
  const limpio = texto.replace(/[\s$,]/g, "");
  return limpio === "" ? undefined : Number(limpio);
}

// --- alta ----------------------------------------------------------------

export const esquemaLicitacion = z.object({
  partida: z.enum(PARTIDAS_OBRA, { error: "Elige la partida." }),
  presupuestoBase: z
    .number({ error: "Escribe el presupuesto base." })
    .positive("El presupuesto base debe ser mayor a cero."),
  invitados: z.array(z.string()).min(1, "Elige al menos un contratista para invitar."),
});

export type LicitacionFormulario = z.input<typeof esquemaLicitacion>;
export type LicitacionValidada = z.output<typeof esquemaLicitacion>;

// --- catálogo ------------------------------------------------------------

/** Un renglón del editor de catálogo: el volumen se teclea como texto. */
export interface CapturaConcepto {
  id: string;
  clave: string;
  descripcion: string;
  unidad: ConceptoLicitacion["unidad"];
  volumen: string;
}

export function capturaDeCatalogo(
  conceptos: readonly ConceptoLicitacion[],
): CapturaConcepto[] {
  return conceptos.map((c) => ({ ...c, volumen: String(c.volumen) }));
}

export function catalogoDeCaptura(
  captura: readonly CapturaConcepto[],
): ConceptoLicitacion[] {
  return captura.map((c) => ({ ...c, volumen: montoDeTexto(c.volumen) ?? Number.NaN }));
}

/** Id del siguiente concepto: `k<n>`, con `n` mayor que los existentes. */
export function siguienteIdConcepto(conceptos: readonly { id: string }[]): string {
  const mayor = conceptos.reduce((max, c) => {
    const n = /^k(\d+)$/.exec(c.id);
    return n ? Math.max(max, Number(n[1])) : max;
  }, 0);
  return `k${mayor + 1}`;
}

/** Catálogo de conceptos: las reglas de `erroresCatalogo`, con el error en su renglón. */
export function esquemaCatalogo(licitacion: Licitacion) {
  return z
    .object({
      conceptos: z.array(
        z.object({
          id: z.string(),
          clave: z.string(),
          descripcion: z.string(),
          unidad: z.enum(UNIDADES),
          volumen: z.string(),
        }),
      ),
    })
    .superRefine((valores, contexto) => {
      const errores = erroresCatalogo(licitacion, catalogoDeCaptura(valores.conceptos));
      if (errores.general) {
        contexto.addIssue({
          code: "custom",
          path: ["conceptos"],
          message: errores.general,
        });
      }
      valores.conceptos.forEach((c, i) => {
        const mensaje = errores.conceptos[c.id];
        if (mensaje) {
          contexto.addIssue({
            code: "custom",
            path: ["conceptos", i, "clave"],
            message: mensaje,
          });
        }
      });
    });
}

export type CatalogoFormulario = z.input<ReturnType<typeof esquemaCatalogo>>;

// --- invitaciones --------------------------------------------------------

export const esquemaInvitaciones = z.object({
  canal: z.enum(["WHATSAPP", "CORREO"]),
  proveedorIds: z.array(z.string()).min(1, "Elige al menos un contratista."),
});

export type InvitacionesFormulario = z.input<typeof esquemaInvitaciones>;

// --- respuesta por precio unitario --------------------------------------

/** Precio unitario tecleado por concepto, tal cual lo escribió quien captura. */
export type CapturaPrecios = Readonly<Record<string, string>>;

/** La captura inicial a partir de una respuesta previa (para corregirla). */
export function capturaDePrecios(
  precios: readonly PrecioConcepto[] | undefined,
): Record<string, string> {
  return Object.fromEntries(
    (precios ?? []).map((p) => [p.conceptoId, String(p.precioUnitario)]),
  );
}

/** Traduce lo tecleado a precios del dominio; los vacíos se omiten y los ilegibles quedan `NaN`. */
export function preciosDeCaptura(
  conceptos: readonly ConceptoLicitacion[],
  captura: CapturaPrecios,
): PrecioConcepto[] {
  return conceptos.flatMap((c) => {
    const precio = montoDeTexto(captura[c.id] ?? "");
    return precio === undefined ? [] : [{ conceptoId: c.id, precioUnitario: precio }];
  });
}

/**
 * Respuesta de un contratista en la ronda abierta: las reglas de
 * `erroresRespuesta`, con el error bajo el precio de cada concepto.
 */
export function esquemaRespuesta(licitacion: Licitacion) {
  return z
    .object({
      proveedorId: z.string().min(1, "Elige el contratista."),
      precios: z.record(z.string(), z.string()),
    })
    .superRefine((valores, contexto) => {
      if (valores.proveedorId === "") return;
      const errores = erroresRespuesta(
        licitacion,
        valores.proveedorId,
        preciosDeCaptura(licitacion.conceptos, valores.precios),
      );
      if (errores.general) {
        contexto.addIssue({
          code: "custom",
          path: ["precios"],
          message: errores.general,
        });
      }
      for (const [conceptoId, mensaje] of Object.entries(errores.precios)) {
        contexto.addIssue({
          code: "custom",
          path: ["precios", conceptoId],
          message: mensaje,
        });
      }
    });
}

export type RespuestaFormulario = z.input<ReturnType<typeof esquemaRespuesta>>;
export type RespuestaValidada = z.output<ReturnType<typeof esquemaRespuesta>>;

// --- ronda por monto (sin catálogo) --------------------------------------

/** Lo que se teclea por proveedor: un monto y si no respondió. */
export interface CapturaProveedor {
  texto: string;
  noRespondio: boolean;
}

/** Convierte lo tecleado en la entrada que entiende el dominio. */
export function entradaDeRonda(
  participantes: readonly string[],
  captura: Readonly<Record<string, CapturaProveedor>>,
): EntradaRonda {
  const entrada: Record<string, number | null> = {};
  for (const id of participantes) {
    const campo = captura[id];
    if (campo?.noRespondio) {
      entrada[id] = null;
      continue;
    }
    const monto = campo ? montoDeTexto(campo.texto) : undefined;
    if (monto !== undefined) entrada[id] = monto;
  }
  return entrada;
}

export function esquemaRonda(licitacion: Licitacion, participantes: readonly string[]) {
  return z
    .object({
      montos: z.record(
        z.string(),
        z.object({ texto: z.string(), noRespondio: z.boolean() }),
      ),
    })
    .superRefine((valores, contexto) => {
      const errores = erroresRonda(
        licitacion,
        entradaDeRonda(participantes, valores.montos),
      );
      if (errores.general) {
        contexto.addIssue({ code: "custom", path: ["montos"], message: errores.general });
      }
      for (const [id, mensaje] of Object.entries(errores.montos)) {
        contexto.addIssue({
          code: "custom",
          path: ["montos", id, "texto"],
          message: mensaje,
        });
      }
    });
}

export type RondaFormulario = z.input<ReturnType<typeof esquemaRonda>>;

// --- descarte y adjudicación ---------------------------------------------

export function esquemaDescarte(licitacion: Licitacion) {
  return z
    .object({
      proveedorId: z.string().min(1, "Elige el contratista."),
      motivo: z.string(),
    })
    .superRefine((valores, contexto) => {
      if (valores.proveedorId === "") return;
      const error = errorDescarte(licitacion, valores.proveedorId, valores.motivo);
      if (error) {
        contexto.addIssue({
          code: "custom",
          path: [valores.motivo.trim() === "" ? "motivo" : "proveedorId"],
          message: error,
        });
      }
    });
}

export type DescarteFormulario = z.input<ReturnType<typeof esquemaDescarte>>;

/** Adjudicación: ganador, motivo y, con catálogo, las fechas del contrato que nace. */
export function esquemaAdjudicacion(licitacion: Licitacion, hoy: FechaISO) {
  return z
    .object({
      ganadorId: z.string().min(1, "Elige al ganador."),
      motivo: z.string(),
      inicioPlan: z.string(),
      finPlan: z.string(),
    })
    .superRefine((valores, contexto) => {
      if (valores.ganadorId === "") return;
      const error = errorAdjudicacion(licitacion, valores.ganadorId, valores.motivo);
      if (error) {
        contexto.addIssue({
          code: "custom",
          path: [valores.motivo.trim() === "" ? "motivo" : "ganadorId"],
          message: error,
        });
      }
      if (!tieneCatalogo(licitacion)) return;
      const errorFechas = errorFechasContrato(
        { inicioPlan: valores.inicioPlan, finPlan: valores.finPlan },
        hoy,
      );
      if (errorFechas) {
        const enInicio =
          valores.inicioPlan === "" ||
          (valores.finPlan !== "" && valores.inicioPlan <= hoy);
        contexto.addIssue({
          code: "custom",
          path: [enInicio ? "inicioPlan" : "finPlan"],
          message: errorFechas,
        });
      }
    });
}

export type AdjudicacionFormulario = z.input<ReturnType<typeof esquemaAdjudicacion>>;
