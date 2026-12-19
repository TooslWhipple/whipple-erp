import type { Alerta } from "@/nucleo/alertas/tipos";
import { contextoDatos } from "@/nucleo/datos/contexto";
import {
  formatCantidad,
  formatFecha,
  formatMoneda,
  formatPorcentaje,
} from "@/nucleo/formato";
import type { FechaISO } from "@/nucleo/tipos";

import type { ContratoConConsumo } from "./datos/servicios-contratos-marco";
import {
  DIAS_URGENTE_POR_VENCER,
  diasParaVencer,
  fraccionDeSaldo,
  nivelDeSaldo,
} from "./dominio/contratos-marco";
import {
  DIAS_DE_ALERTA_DE_CIERRE,
  DIAS_URGENTE_DE_CIERRE,
  diasParaCerrar,
  puntuacionDeEncaje,
  textoDeCierre,
  type LicitacionDeVenta,
} from "./dominio/licitaciones-de-venta";

/*
 * Alertas de licitaciones de venta y contratos marco (sub-plan 13b del
 * catálogo 88, decisión 11). Son globales, sin sucursal; cada una lleva el
 * permiso de ver de su pantalla y la ruta con `?id=`. El tablero operativo
 * (17) reúne las de licitaciones por cerrar con `reunirAlertas`.
 */

const REGLA_LICITACION = "obra.licitacion-por-cerrar";
const REGLA_POR_VENCER = "obra.contrato-marco-por-vencer";
const REGLA_POR_AGOTARSE = "obra.contrato-marco-por-agotarse";

/**
 * Una alerta por licitación por validar que cierra en 7 días o menos o que
 * cerró hace 7 días o menos: urgente a 2 días o menos (o ya cerrada).
 */
export function alertasDeLicitaciones(
  licitaciones: readonly LicitacionDeVenta[],
  hoy: FechaISO,
): Alerta[] {
  return licitaciones.flatMap((licitacion) => {
    const dias = diasParaCerrar(licitacion, hoy);
    if (
      licitacion.estado !== "POR_VALIDAR" ||
      Math.abs(dias) > DIAS_DE_ALERTA_DE_CIERRE
    ) {
      return [];
    }
    return [
      {
        id: `${REGLA_LICITACION}:${licitacion.id}`,
        regla: REGLA_LICITACION,
        etiquetaRegla: "Licitaciones por cerrar",
        modulo: "obra",
        severidad: dias <= DIAS_URGENTE_DE_CIERRE ? "URGENTE" : "ATENCION",
        titulo: `${licitacion.folio} · ${licitacion.titulo}`,
        detalle: `Encaje ${puntuacionDeEncaje(licitacion.valoraciones)} de 100; ${textoDeCierre(dias)} sin decidir.`,
        fecha: hoy,
        ruta: `/obra/licitaciones-de-venta?id=${licitacion.id}`,
        permiso: "obra.licitaciones-de-venta.ver",
      },
    ];
  });
}

/** Las alertas «por vencer» y «por agotarse» de los avisos de cada contrato vigente. */
export function alertasDeContratosMarco(
  contratos: readonly Pick<ContratoConConsumo, "contrato" | "consumo" | "avisos">[],
  hoy: FechaISO,
): Alerta[] {
  return contratos.flatMap(({ contrato, consumo, avisos }) => {
    const base = {
      modulo: "obra" as const,
      titulo: `${contrato.folio} · ${contrato.titulo}`,
      fecha: hoy,
      ruta: `/obra/contratos-marco?id=${contrato.id}`,
      permiso: "obra.contratos-marco.ver",
    };
    return avisos.map((aviso): Alerta => {
      if (aviso === "POR_VENCER") {
        const dias = diasParaVencer(contrato, hoy);
        return {
          ...base,
          id: `${REGLA_POR_VENCER}:${contrato.id}`,
          regla: REGLA_POR_VENCER,
          etiquetaRegla: "Contratos marco por vencer",
          severidad: dias <= DIAS_URGENTE_POR_VENCER ? "URGENTE" : "ATENCION",
          detalle:
            dias === 0
              ? "Vence hoy."
              : `Vence en ${formatCantidad(dias, "día", "días")}, el ${formatFecha(contrato.vigenciaFin)}.`,
        };
      }
      const fraccion = fraccionDeSaldo(contrato, consumo);
      return {
        ...base,
        id: `${REGLA_POR_AGOTARSE}:${contrato.id}`,
        regla: REGLA_POR_AGOTARSE,
        etiquetaRegla: "Contratos marco por agotarse",
        severidad: nivelDeSaldo(fraccion) === "CRITICO" ? "URGENTE" : "ATENCION",
        detalle: `Saldo de ${formatMoneda(consumo.saldo)}, ${formatPorcentaje(fraccion, 0)} del monto máximo.`,
      };
    });
  });
}

/** Lo que carga el aporte: las alertas de licitaciones y contratos marco de hoy. */
export async function alertasDeVenta(): Promise<Alerta[]> {
  const [{ repoLicitacionesDeVenta }, { contratosConConsumo }] = await Promise.all([
    import("./datos/repositorios-venta"),
    import("./datos/servicios-contratos-marco"),
  ]);
  const { hoy } = contextoDatos();
  const [licitaciones, contratos] = await Promise.all([
    repoLicitacionesDeVenta.listarTodas(),
    contratosConConsumo(hoy),
  ]);
  return [
    ...alertasDeLicitaciones(licitaciones, hoy),
    ...alertasDeContratosMarco(contratos, hoy),
  ];
}
