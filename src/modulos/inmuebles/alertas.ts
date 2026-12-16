import type { Alerta } from "@/nucleo/alertas/tipos";
import { contextoDatos } from "@/nucleo/datos/contexto";
import { diasEntre } from "@/nucleo/fechas";
import { formatFecha, formatMoneda } from "@/nucleo/formato";
import type { FechaISO } from "@/nucleo/tipos";

import { DIAS_URGENTE, contratoPorVencer, contratosPorLocal } from "./dominio/ocupacion";
import type { CambioDePrecio, ContratoRenta, Local, Plaza } from "./dominio/tipos";

const REGLA_POR_VENCER = "inmuebles.contrato-por-vencer";
const REGLA_CAMBIO_PENDIENTE = "inmuebles.cambio-de-precio-pendiente";

/**
 * Contratos vigentes que vencen en 90 días o menos, o que ya vencieron sin
 * renovación: URGENTE a 30 días o menos (o vencido), ATENCION de 31 a 90.
 */
export function alertasContratosPorVencer(
  contratos: readonly ContratoRenta[],
  locales: readonly Local[],
  plazas: readonly Plaza[],
  hoy: FechaISO,
): Alerta[] {
  const localDe = new Map(locales.map((l) => [l.id, l]));
  const plazaDe = new Map(plazas.map((p) => [p.id, p]));
  return [...contratosPorLocal(contratos)].flatMap(([localId, delLocal]) => {
    const local = localDe.get(localId);
    const plaza = local ? plazaDe.get(local.plazaId) : undefined;
    if (!local || !plaza) return [];
    return delLocal
      .filter((contrato) => contratoPorVencer(contrato, delLocal, hoy))
      .map((contrato) => {
        const dias = diasEntre(hoy, contrato.fin);
        return {
          id: `${REGLA_POR_VENCER}:${contrato.id}`,
          regla: REGLA_POR_VENCER,
          etiquetaRegla: "Contratos de renta por vencer",
          modulo: "inmuebles",
          severidad: dias <= DIAS_URGENTE ? "URGENTE" : "ATENCION",
          titulo:
            dias < 0
              ? `${contrato.folio} venció hace ${-dias} días`
              : `${contrato.folio} vence en ${dias} días`,
          detalle: `Local ${local.codigo} de ${plaza.nombre}, renta de ${formatMoneda(contrato.rentaMensual)}; termina el ${formatFecha(contrato.fin)}.`,
          fecha: contrato.fin,
          ruta: `/inmuebles/plazas/${plaza.id}?local=${local.id}`,
          permiso: "inmuebles.plazas.ver",
          sucursalId: plaza.sucursalId,
        } satisfies Alerta;
      });
  });
}

/** Una alerta por plaza con cambios de precio por aprobar. */
export function alertasCambiosPendientes(
  cambios: readonly CambioDePrecio[],
  locales: readonly Local[],
  plazas: readonly Plaza[],
): Alerta[] {
  const plazaDeLocal = new Map(locales.map((l) => [l.id, l.plazaId]));
  const pendientesPorPlaza = new Map<string, CambioDePrecio[]>();
  for (const cambio of cambios) {
    const plazaId = plazaDeLocal.get(cambio.localId);
    if (cambio.estado !== "PENDIENTE" || plazaId === undefined) continue;
    pendientesPorPlaza.set(plazaId, [...(pendientesPorPlaza.get(plazaId) ?? []), cambio]);
  }
  return plazas.flatMap((plaza) => {
    const pendientes = pendientesPorPlaza.get(plaza.id);
    if (!pendientes) return [];
    const masAntiguo = pendientes
      .map((c) => c.creadoEn.slice(0, 10))
      .reduce((menor, fecha) => (fecha < menor ? fecha : menor));
    return [
      {
        id: `${REGLA_CAMBIO_PENDIENTE}:${plaza.id}`,
        regla: REGLA_CAMBIO_PENDIENTE,
        etiquetaRegla: "Cambios de precio por aprobar",
        modulo: "inmuebles",
        severidad: "ATENCION",
        titulo: `${pendientes.length} ${pendientes.length === 1 ? "cambio de precio" : "cambios de precio"} por aprobar en ${plaza.nombre}`,
        detalle: "La actualización anual de su regla semiautomática espera aprobación.",
        fecha: masAntiguo,
        ruta: "/inmuebles/precios",
        permiso: "inmuebles.precios.aprobar",
        sucursalId: plaza.sucursalId,
      } satisfies Alerta,
    ];
  });
}

/** Las alertas de inmuebles de todas las sucursales; es lo que carga el manifiesto. */
export async function alertasDeInmuebles(): Promise<Alerta[]> {
  const { repoCambiosDePrecio, repoContratos, repoLocales, repoPlazas } =
    await import("./datos/repositorios");
  const { hoy } = contextoDatos();
  const [plazas, locales, contratos, cambios] = await Promise.all([
    repoPlazas.listarTodas(),
    repoLocales.listarTodas(),
    repoContratos.listarTodas(),
    repoCambiosDePrecio.listarTodas(),
  ]);
  return [
    ...alertasContratosPorVencer(contratos, locales, plazas, hoy),
    ...alertasCambiosPendientes(cambios, locales, plazas),
  ];
}
