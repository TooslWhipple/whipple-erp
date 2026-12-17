import { z } from "zod";

import type { Local } from "@/modulos/inmuebles";
import { esRfcValido, normalizarRfc, tipoPersonaDeRfc } from "@/nucleo/rfc";
import type { FechaISO } from "@/nucleo/tipos";

import { GIROS } from "../../dominio/ocupacion";
import { ORIGENES_DE_PROSPECTO, campanaVigente } from "../../operacion/dominio/campanas";
import type { Campana } from "../../operacion/dominio/tipos";
import type { Giro, ReglaActualizacion } from "../../dominio/tipos";
import type { EntradaCotizacion } from "../datos/servicios";
import {
  DEPOSITO_MAXIMO,
  DEPOSITO_MINIMO,
  DEPOSITO_POR_OMISION,
  GRACIA_POR_OMISION,
  PLAZO_MAXIMO,
  PLAZO_MINIMO,
} from "../dominio/cotizacion";
import type { CotizacionRenta } from "../dominio/tipos";

export type TipoDestinatario = "CLIENTE" | "PROSPECTO";

/** Plazo por omisión de una cotización nueva, en meses. */
export const PLAZO_POR_OMISION = 12;

const MENSAJE_PLAZO = `El plazo va de ${PLAZO_MINIMO} a ${PLAZO_MAXIMO} meses.`;
const MENSAJE_DEPOSITO = `El depósito va de ${DEPOSITO_MINIMO} a ${DEPOSITO_MAXIMO} meses.`;

export const campoRenta = z
  .number({ error: "Escribe la renta mensual." })
  .positive("La renta debe ser mayor que cero.");

export const campoPlazo = z
  .number({ error: "Escribe el plazo en meses." })
  .int(MENSAJE_PLAZO)
  .min(PLAZO_MINIMO, MENSAJE_PLAZO)
  .max(PLAZO_MAXIMO, MENSAJE_PLAZO);

const campoGracia = z
  .number({ error: "Escribe los meses de gracia; pueden ser 0." })
  .int("Los meses de gracia son enteros.")
  .min(0, "Los meses de gracia no pueden ser negativos.");

/** Los meses de gracia no pueden cubrir todo el plazo. */
function graciaDentroDelPlazo(
  valores: { mesesGracia: number; plazoMeses: number },
  contexto: z.RefinementCtx,
): void {
  if (valores.mesesGracia >= valores.plazoMeses) {
    contexto.addIssue({
      code: "custom",
      path: ["mesesGracia"],
      message: "La gracia debe ser menor que el plazo.",
    });
  }
}

/** El editor de la cotización (decisiones 4 y 5): la renta bajo el mínimo sí se guarda. */
export const esquemaCotizacion = z
  .object({
    localId: z.string().min(1, "Elige el local."),
    tipoDestinatario: z.enum(["CLIENTE", "PROSPECTO"]),
    clienteId: z.string(),
    prospectoNombre: z.string().trim().max(120, "Usa un nombre de hasta 120 caracteres."),
    prospectoRfc: z.string().trim(),
    prospectoTipoPersona: z.enum(["FISICA", "MORAL"]),
    prospectoContacto: z.string().trim().max(120, "Usa hasta 120 caracteres."),
    /** Vacío: sin origen (es opcional). */
    prospectoOrigen: z.union([z.enum(ORIGENES_DE_PROSPECTO), z.literal("")]),
    /** Vacío: sin campaña. La campaña no restringe el origen. */
    prospectoCampanaId: z.string(),
    giro: z.enum(GIROS),
    nombreComercial: z
      .string()
      .trim()
      .min(1, "Escribe el nombre comercial.")
      .max(80, "El nombre comercial admite hasta 80 caracteres."),
    rentaMensual: campoRenta,
    plazoMeses: campoPlazo,
    depositoMeses: z
      .number({ error: "Escribe los meses de depósito." })
      .int("Los meses de depósito son enteros.")
      .min(DEPOSITO_MINIMO, MENSAJE_DEPOSITO)
      .max(DEPOSITO_MAXIMO, MENSAJE_DEPOSITO),
    mesesGracia: campoGracia,
    inicioContrato: z.string().min(1, "Elige el inicio del contrato."),
    /** `null`: se pacta la regla efectiva del local. */
    reglaPropia: z.custom<ReglaActualizacion>().nullable(),
    vendedorId: z.string().min(1, "Elige el vendedor."),
    aval: z.string().trim().max(120, "Usa hasta 120 caracteres."),
  })
  .superRefine((valores, contexto) => {
    graciaDentroDelPlazo(valores, contexto);
    if (valores.tipoDestinatario === "CLIENTE") {
      if (!valores.clienteId) {
        contexto.addIssue({
          code: "custom",
          path: ["clienteId"],
          message: "Elige el cliente.",
        });
      }
      return;
    }
    if (!valores.prospectoNombre) {
      contexto.addIssue({
        code: "custom",
        path: ["prospectoNombre"],
        message: "Escribe el nombre del prospecto.",
      });
    }
    const rfc = normalizarRfc(valores.prospectoRfc);
    if (rfc && !esRfcValido(rfc)) {
      contexto.addIssue({
        code: "custom",
        path: ["prospectoRfc"],
        message: "El RFC no tiene un formato válido.",
      });
    } else if (rfc && tipoPersonaDeRfc(rfc) !== valores.prospectoTipoPersona) {
      contexto.addIssue({
        code: "custom",
        path: ["prospectoRfc"],
        message: "El RFC no corresponde al tipo de persona.",
      });
    }
  });

export type CotizacionFormulario = z.infer<typeof esquemaCotizacion>;

/** Formulario de una cotización nueva: la renta nace en el precio de lista (decisión 5). */
export function cotizacionVacia(
  local: Pick<Local, "id" | "precioVigente"> | undefined,
  vendedorId: string,
  hoy: FechaISO,
  giro: Giro,
): CotizacionFormulario {
  return {
    localId: local?.id ?? "",
    tipoDestinatario: "CLIENTE",
    clienteId: "",
    prospectoNombre: "",
    prospectoRfc: "",
    prospectoTipoPersona: "MORAL",
    prospectoContacto: "",
    prospectoOrigen: "",
    prospectoCampanaId: "",
    giro,
    nombreComercial: "",
    rentaMensual: local ? local.precioVigente : Number.NaN,
    plazoMeses: PLAZO_POR_OMISION,
    depositoMeses: DEPOSITO_POR_OMISION,
    mesesGracia: GRACIA_POR_OMISION,
    inicioContrato: hoy,
    reglaPropia: null,
    vendedorId,
    aval: "",
  };
}

export function formularioDeCotizacion(
  cotizacion: CotizacionRenta,
): CotizacionFormulario {
  const { destinatario } = cotizacion;
  const prospecto =
    destinatario.tipo === "PROSPECTO" ? destinatario.prospecto : undefined;
  return {
    localId: cotizacion.localId,
    tipoDestinatario: destinatario.tipo,
    clienteId: destinatario.tipo === "CLIENTE" ? destinatario.clienteId : "",
    prospectoNombre: prospecto?.nombre ?? "",
    prospectoRfc: prospecto?.rfc ?? "",
    prospectoTipoPersona: prospecto?.tipoPersona ?? "MORAL",
    prospectoContacto: prospecto?.contacto ?? "",
    prospectoOrigen: prospecto?.origen ?? "",
    prospectoCampanaId: prospecto?.campanaId ?? "",
    giro: cotizacion.giro,
    nombreComercial: cotizacion.nombreComercial,
    rentaMensual: cotizacion.rentaMensual,
    plazoMeses: cotizacion.plazoMeses,
    depositoMeses: cotizacion.depositoMeses,
    mesesGracia: cotizacion.mesesGracia,
    inicioContrato: cotizacion.inicioContrato,
    reglaPropia: cotizacion.reglaPactada,
    vendedorId: cotizacion.vendedorId,
    aval: cotizacion.aval ?? "",
  };
}

/** La entrada del servicio; sin regla propia se pacta la del local. */
export function entradaDeFormulario(
  valores: CotizacionFormulario,
  local: Pick<Local, "regla">,
): EntradaCotizacion {
  return {
    destinatario:
      valores.tipoDestinatario === "CLIENTE"
        ? { tipo: "CLIENTE", clienteId: valores.clienteId }
        : {
            tipo: "PROSPECTO",
            prospecto: {
              nombre: valores.prospectoNombre,
              tipoPersona: valores.prospectoTipoPersona,
              ...(valores.prospectoRfc
                ? { rfc: normalizarRfc(valores.prospectoRfc) }
                : {}),
              ...(valores.prospectoContacto
                ? { contacto: valores.prospectoContacto }
                : {}),
              ...(valores.prospectoOrigen ? { origen: valores.prospectoOrigen } : {}),
              ...(valores.prospectoCampanaId
                ? { campanaId: valores.prospectoCampanaId }
                : {}),
            },
          },
    giro: valores.giro,
    nombreComercial: valores.nombreComercial,
    rentaMensual: valores.rentaMensual,
    plazoMeses: valores.plazoMeses,
    depositoMeses: valores.depositoMeses,
    mesesGracia: valores.mesesGracia,
    inicioContrato: valores.inicioContrato,
    reglaPactada: valores.reglaPropia ?? local.regla,
    vendedorId: valores.vendedorId,
    aval: valores.aval || undefined,
  };
}

/**
 * Campañas que ofrece el selector de una cotización a prospecto: las vigentes
 * de la sucursal de la cotización más la que ya trae, aunque haya terminado,
 * para no perderla al editar (sub-plan 12, decisión 21f).
 */
export function opcionesDeCampana(
  campanas: readonly Campana[],
  sucursalId: string | undefined,
  hoy: FechaISO,
  actualId: string,
): Campana[] {
  return campanas.filter(
    (campana) =>
      campana.id === actualId ||
      (campana.sucursalId === sucursalId && campanaVigente(campana, hoy)),
  );
}

/** Renegociación: renta, plazo y gracia de la oferta nueva. */
export const esquemaOferta = z
  .object({ rentaMensual: campoRenta, plazoMeses: campoPlazo, mesesGracia: campoGracia })
  .superRefine(graciaDentroDelPlazo);

export type OfertaFormulario = z.infer<typeof esquemaOferta>;
