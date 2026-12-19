import type { TonoChip } from "@/components/shared";
import type { Autorizacion } from "@/nucleo/autorizaciones";
import { redondearCentavos, sumar } from "@/nucleo/dinero";
import type { EntidadDeSucursal } from "@/nucleo/tipos";

import { excepcionQueCubre } from "../../comercializacion/dominio/candados";
import { mesesDeContrato } from "../../comercializacion/dominio/contratos";
import type { CotizacionRenta } from "../../comercializacion/dominio/tipos";
import type { ContratoRenta } from "../../dominio/tipos";
import type { Comision, ConceptoDeComision, EsquemaDeComisiones } from "./tipos";

/*
 * Comisiones del equipo comercial al firmar un contrato (decisiones 13 y 14 del
 * sub-plan 12). La lógica es la de finco: el dominio no resuelve quién vendió
 * ni si hubo excepción; quien llama le pasa el cierre ya resuelto.
 */

/** Los porcentajes y los mandos medios de un esquema, sin la fila que lo guarda. */
export type ReglasDeComisiones = Omit<EsquemaDeComisiones, keyof EntidadDeSucursal>;

/** Esquema con que arranca cada sucursal (por validar con Allan). */
export const ESQUEMA_INICIAL_DE_COMISIONES: ReglasDeComisiones = {
  asesorPct: 4,
  bonoSinExcepcionPct: 1,
  mandoMedioPct: 1,
  mandosMedios: ["usr-009"],
};

/** La fila del esquema de una sucursal (decisión 13: una por sucursal), si ya la tiene. */
export function filaDeEsquema(
  filas: readonly EsquemaDeComisiones[],
  sucursalId: string | null,
): EsquemaDeComisiones | undefined {
  return filas.find((fila) => fila.sucursalId === sucursalId);
}

/** El esquema con que comisiona una sucursal: su fila, o el inicial si aún no tiene. */
export function esquemaDe(
  filas: readonly EsquemaDeComisiones[],
  sucursalId: string | null,
): ReglasDeComisiones {
  return filaDeEsquema(filas, sucursalId) ?? ESQUEMA_INICIAL_DE_COMISIONES;
}

/** Meses del primer año que pagan renta. */
const MESES_DEL_PRIMER_ANIO = 12;

export const CONCEPTOS_DE_COMISION: readonly ConceptoDeComision[] = [
  "ASESOR",
  "BONO_SIN_EXCEPCION",
  "MANDO_MEDIO",
];

export const ETIQUETA_CONCEPTO_DE_COMISION: Readonly<Record<ConceptoDeComision, string>> =
  {
    ASESOR: "Asesor",
    BONO_SIN_EXCEPCION: "Bono sin excepción",
    MANDO_MEDIO: "Mando medio",
  };

export const TONO_CONCEPTO_DE_COMISION: Readonly<Record<ConceptoDeComision, TonoChip>> = {
  ASESOR: "azul",
  BONO_SIN_EXCEPCION: "verde",
  MANDO_MEDIO: "morado",
};

/** Meses cobrados del primer año: `max(0, min(12, plazo) − gracia)`. */
export function mesesCobrados(plazoMeses: number, mesesGracia: number): number {
  return Math.max(0, Math.min(MESES_DEL_PRIMER_ANIO, plazoMeses) - mesesGracia);
}

/** Lo que una comisión calculada aún no tiene: la entidad y la fecha en que se genera. */
export type ComisionCalculada = Omit<Comision, keyof EntidadDeSucursal | "generadaEl">;

/**
 * Comisiones de un contrato con el esquema dado. Base = renta mensual × meses
 * cobrados, a centavos. El asesor siempre; el bono solo si no hubo excepción
 * autorizada; el mando medio por cada mando distinto del vendedor. Un concepto
 * cuyo monto sale en cero no se genera.
 */
export function calcularComisiones(
  contrato: { id: string; rentaMensual: number },
  esquema: ReglasDeComisiones,
  cierre: { vendedorId: string; requirioExcepcion: boolean; mesesCobrados: number },
): ComisionCalculada[] {
  const base = redondearCentavos(contrato.rentaMensual * cierre.mesesCobrados);
  const comisiones: ComisionCalculada[] = [];
  const agregar = (
    concepto: ConceptoDeComision,
    usuarioId: string,
    porcentaje: number,
  ) => {
    const monto = redondearCentavos((base * porcentaje) / 100);
    if (monto <= 0) return;
    comisiones.push({
      contratoId: contrato.id,
      usuarioId,
      concepto,
      base,
      porcentaje,
      monto,
    });
  };
  agregar("ASESOR", cierre.vendedorId, esquema.asesorPct);
  if (!cierre.requirioExcepcion) {
    agregar("BONO_SIN_EXCEPCION", cierre.vendedorId, esquema.bonoSinExcepcionPct);
  }
  for (const mandoId of new Set(esquema.mandosMedios)) {
    if (mandoId !== cierre.vendedorId) {
      agregar("MANDO_MEDIO", mandoId, esquema.mandoMedioPct);
    }
  }
  return comisiones;
}

/** Lo que decide las comisiones de un contrato al firmarse. */
export type ContratoQueComisiona = Pick<
  ContratoRenta,
  | "id"
  | "rentaMensual"
  | "inicio"
  | "fin"
  | "mesesGracia"
  | "cotizacionId"
  | "contratoAnteriorId"
>;

/**
 * Las comisiones de la firma de un contrato (decisión 14). Ninguna si no viene
 * de la cotización recibida, si su vendedor no es del equipo comercial o si es
 * una renovación. El bono sin excepción se pierde con una excepción de precio
 * autorizada que cubra la renta (`excepcionQueCubre`); la base son los meses
 * cobrados del primer año del plazo del contrato.
 */
export function comisionesDeFirma(
  contrato: ContratoQueComisiona,
  cotizacion: Pick<CotizacionRenta, "id" | "vendedorId"> | undefined,
  esVendedor: (usuarioId: string) => boolean,
  autorizaciones: readonly Autorizacion[],
  esquema: ReglasDeComisiones,
): ComisionCalculada[] {
  if (
    cotizacion === undefined ||
    cotizacion.id !== contrato.cotizacionId ||
    contrato.contratoAnteriorId !== undefined ||
    !esVendedor(cotizacion.vendedorId)
  ) {
    return [];
  }
  return calcularComisiones(contrato, esquema, {
    vendedorId: cotizacion.vendedorId,
    requirioExcepcion:
      excepcionQueCubre(autorizaciones, cotizacion.id, contrato.rentaMensual) !==
      undefined,
    mesesCobrados: mesesCobrados(mesesDeContrato(contrato), contrato.mesesGracia),
  });
}

/** Generado, pagado y pendiente de un conjunto de comisiones. */
export function totalesDeComisiones(
  comisiones: readonly Pick<Comision, "monto" | "pagadaEl">[],
): { generado: number; pagado: number; pendiente: number } {
  const generado = sumar(comisiones.map((comision) => comision.monto));
  const pagado = sumar(
    comisiones.flatMap((comision) =>
      comision.pagadaEl === undefined ? [] : [comision.monto],
    ),
  );
  return { generado, pagado, pendiente: redondearCentavos(generado - pagado) };
}
