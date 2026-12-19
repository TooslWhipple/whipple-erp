import type { Alerta } from "@/nucleo/alertas/tipos";
import { contextoDatos } from "@/nucleo/datos/contexto";
import { diasEntre } from "@/nucleo/fechas";
import { formatFecha } from "@/nucleo/formato";
import type { FechaISO } from "@/nucleo/tipos";

import type { ContratoRenta, Local } from "../dominio/tipos";
import { semaforoDesarrollo } from "../terrenos/dominio/desarrollos";
import { apartadoLoteVencido } from "../terrenos/dominio/lotes";
import type { Desarrollo, Lote } from "../terrenos/dominio/tipos";
import type { CotizacionRenta } from "./dominio/tipos";

const REGLA_COTIZACION = "inmuebles.cotizacion-por-vencer";
const REGLA_EN_FIRMA = "inmuebles.contrato-en-firma";
const REGLA_DESARROLLO = "inmuebles.desarrollo-atrasado";
const REGLA_APARTADO_LOTE = "inmuebles.apartado-de-lote-vencido";

/** Una cotización enviada sale por vencer a estos días o menos de su vigencia. */
export const DIAS_COTIZACION_POR_VENCER = 3;
/** Un contrato sale atorado cuando lleva más de estos días en firma. */
export const DIAS_MAXIMOS_EN_FIRMA = 7;

function dias(n: number): string {
  return `${n} ${n === 1 ? "día" : "días"}`;
}

/** Cotizaciones enviadas a 3 días o menos de vencer (decisión 18). */
export function alertasCotizacionesPorVencer(
  cotizaciones: readonly CotizacionRenta[],
  locales: readonly Pick<Local, "id" | "codigo">[],
  hoy: FechaISO,
): Alerta[] {
  const codigoDe = new Map(locales.map((l) => [l.id, l.codigo]));
  return cotizaciones.flatMap((cotizacion) => {
    const faltan = diasEntre(hoy, cotizacion.vigenteHasta);
    const codigo = codigoDe.get(cotizacion.localId);
    if (
      cotizacion.estado !== "ENVIADA" ||
      faltan < 0 ||
      faltan > DIAS_COTIZACION_POR_VENCER ||
      codigo === undefined
    ) {
      return [];
    }
    return [
      {
        id: `${REGLA_COTIZACION}:${cotizacion.id}`,
        regla: REGLA_COTIZACION,
        etiquetaRegla: "Cotizaciones de renta por vencer",
        modulo: "inmuebles",
        severidad: "ATENCION",
        titulo:
          faltan === 0
            ? `${cotizacion.folio} vence hoy`
            : `${cotizacion.folio} vence en ${dias(faltan)}`,
        detalle: `Cotización del local ${codigo}, vigente hasta el ${formatFecha(cotizacion.vigenteHasta)}.`,
        fecha: cotizacion.vigenteHasta,
        ruta: `/inmuebles/cotizaciones/${cotizacion.folio}`,
        permiso: "inmuebles.contratos.generar",
        sucursalId: cotizacion.sucursalId,
      } satisfies Alerta,
    ];
  });
}

/**
 * Contratos con más de 7 días en firma, contados desde su `actualizadoEn`:
 * ningún servicio los modifica mientras esperan la firma (decisión 18).
 */
export function alertasContratosEnFirma(
  contratos: readonly ContratoRenta[],
  hoy: FechaISO,
): Alerta[] {
  return contratos.flatMap((contrato) => {
    const desde = contrato.actualizadoEn.slice(0, 10);
    const transcurridos = diasEntre(desde, hoy);
    if (contrato.estado !== "EN_FIRMA" || transcurridos <= DIAS_MAXIMOS_EN_FIRMA)
      return [];
    return [
      {
        id: `${REGLA_EN_FIRMA}:${contrato.id}`,
        regla: REGLA_EN_FIRMA,
        etiquetaRegla: "Contratos de renta detenidos en firma",
        modulo: "inmuebles",
        severidad: "ATENCION",
        titulo: `${contrato.folio} lleva ${dias(transcurridos)} en firma`,
        detalle: `Se envió a firma el ${formatFecha(desde)} y sigue sin firmarse.`,
        fecha: desde,
        ruta: `/inmuebles/contratos/${contrato.folio}`,
        permiso: "inmuebles.contratos.firmar",
        sucursalId: contrato.sucursalId,
      } satisfies Alerta,
    ];
  });
}

/** Desarrollos con el semáforo en rojo. */
export function alertasDesarrollosAtrasados(
  desarrollos: readonly Desarrollo[],
  hoy: FechaISO,
): Alerta[] {
  return desarrollos
    .filter((d) => semaforoDesarrollo(d, hoy) === "ROJO")
    .map(
      (desarrollo) =>
        ({
          id: `${REGLA_DESARROLLO}:${desarrollo.id}`,
          regla: REGLA_DESARROLLO,
          etiquetaRegla: "Desarrollos atrasados",
          modulo: "inmuebles",
          severidad: "URGENTE",
          titulo: `${desarrollo.nombre} va atrasado`,
          detalle: `Lleva ${desarrollo.avancePct}% de avance con fecha objetivo del ${formatFecha(desarrollo.fechaObjetivo)}.`,
          fecha: hoy,
          ruta: `/inmuebles/terrenos/${desarrollo.id}`,
          permiso: "inmuebles.terrenos.ver",
          sucursalId: desarrollo.sucursalId,
        }) satisfies Alerta,
    );
}

/** Lotes apartados cuya vigencia ya pasó: se liberan a mano. */
export function alertasApartadosDeLoteVencidos(
  lotes: readonly Lote[],
  desarrollos: readonly Pick<Desarrollo, "id" | "nombre">[],
  hoy: FechaISO,
): Alerta[] {
  const nombreDe = new Map(desarrollos.map((d) => [d.id, d.nombre]));
  return lotes.flatMap((lote) => {
    const desarrollo = nombreDe.get(lote.desarrolloId);
    if (!apartadoLoteVencido(lote, hoy) || desarrollo === undefined) return [];
    return [
      {
        id: `${REGLA_APARTADO_LOTE}:${lote.id}`,
        regla: REGLA_APARTADO_LOTE,
        etiquetaRegla: "Apartados de lotes vencidos",
        modulo: "inmuebles",
        severidad: "ATENCION",
        titulo: `El apartado del lote ${lote.clave} venció`,
        detalle: `${desarrollo}: apartado hasta el ${formatFecha(lote.apartadoHasta)}. Véndelo o libéralo.`,
        fecha: lote.apartadoHasta,
        ruta: `/inmuebles/terrenos/${lote.desarrolloId}`,
        permiso: "inmuebles.lotes.operar",
        sucursalId: lote.sucursalId,
      } satisfies Alerta,
    ];
  });
}

/** Las alertas de comercialización y terrenos de todas las sucursales; las carga el aporte. */
export async function alertasDeComercializacion(): Promise<Alerta[]> {
  const [
    { repoContratos, repoLocales },
    { repoCotizaciones },
    { repoDesarrollos, repoLotes },
  ] = await Promise.all([
    import("../datos/repositorios"),
    import("./datos/repositorios"),
    import("../terrenos/datos/repositorios"),
  ]);
  const { hoy } = contextoDatos();
  const [cotizaciones, locales, contratos, desarrollos, lotes] = await Promise.all([
    repoCotizaciones.listarTodas(),
    repoLocales.listarTodas(),
    repoContratos.listarTodas(),
    repoDesarrollos.listarTodas(),
    repoLotes.listarTodas(),
  ]);
  return [
    ...alertasCotizacionesPorVencer(cotizaciones, locales, hoy),
    ...alertasContratosEnFirma(contratos, hoy),
    ...alertasDesarrollosAtrasados(desarrollos, hoy),
    ...alertasApartadosDeLoteVencidos(lotes, desarrollos, hoy),
  ];
}
