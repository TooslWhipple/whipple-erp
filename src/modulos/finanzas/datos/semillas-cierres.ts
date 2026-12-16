import { redondearCentavos } from "@/nucleo/dinero";
import { diasEntre, sumarDias } from "@/nucleo/fechas";
import { crearPrng } from "@/nucleo/prng";
import type { FechaISO } from "@/nucleo/tipos";

import {
  DIAS_CIERRES_PENDIENTES,
  diferenciaDeEfectivo,
  esCobroDeAsesor,
  esperadoPorMetodo,
  type CierreDiario,
} from "../dominio/cierres";
import { semillaPagos } from "./semillas";

/*
 * Semilla de cierres diarios (sub-plan 07, decisión 16): pura, determinista y
 * calculada de los cobros ya sembrados de los usuarios de Finanzas. Solo
 * cierres `CERRADO` de días anteriores a hoy (para no bloquear los cobros de
 * hoy), con diferencias chicas en algunos y efectivo entregado en cero donde
 * no hubo efectivo. Cubre los días con cobros de los últimos 30 días salvo los
 * dos más recientes de la última semana, para que la alerta se vea sin
 * inundar la bandeja.
 */

const SEMILLA_CIERRES = 2026_12_17;

/** Días hacia atrás con cierres sembrados. */
const DIAS_CON_CIERRES = 30;

/** Días con cobros de la última semana que se dejan sin cerrar. */
const SIN_CERRAR = 2;

/** Cada cuántos cierres con efectivo uno trae una diferencia chica (el segundo de cada grupo). */
const CADA_DIFERENCIA = 3;

function construir(hoy: FechaISO): CierreDiario[] {
  const prng = crearPrng(SEMILLA_CIERRES);
  const pagos = semillaPagos(hoy);
  const desde = sumarDias(hoy, -DIAS_CON_CIERRES);
  const pares = new Map<
    string,
    { asesorId: string; fecha: FechaISO; sucursalId: string }
  >();
  for (const pago of pagos) {
    if (esCobroDeAsesor(pago) && pago.fecha < hoy && pago.fecha >= desde) {
      pares.set(`${pago.registradoPor}|${pago.fecha}`, {
        asesorId: pago.registradoPor,
        fecha: pago.fecha,
        sucursalId: pago.sucursalId,
      });
    }
  }
  const ordenados = [...pares.values()].sort(
    (a, b) => b.fecha.localeCompare(a.fecha) || a.asesorId.localeCompare(b.asesorId),
  );
  const sinCerrar = new Set(
    ordenados
      .filter((par) => diasEntre(par.fecha, hoy) <= DIAS_CIERRES_PENDIENTES)
      .slice(0, SIN_CERRAR),
  );
  let conEfectivo = 0;
  return ordenados
    .filter((par) => !sinCerrar.has(par))
    .reverse()
    .map((par, indice): CierreDiario => {
      const esperado = esperadoPorMetodo(pagos, par.asesorId, par.fecha);
      if (esperado.EFECTIVO > 0) conEfectivo += 1;
      const faltante =
        esperado.EFECTIVO > 0 && conEfectivo % CADA_DIFERENCIA === 2
          ? redondearCentavos(prng.entero(1_000, 15_000) / 100)
          : 0;
      const efectivoEntregado = Math.max(
        0,
        redondearCentavos(esperado.EFECTIVO - faltante),
      );
      const cerradoEn = `${par.fecha}T19:30:00`;
      return {
        id: `cie-${String(indice + 1).padStart(4, "0")}`,
        sucursalId: par.sucursalId,
        asesorId: par.asesorId,
        fecha: par.fecha,
        esperado,
        efectivoEntregado,
        diferencia: diferenciaDeEfectivo(esperado, efectivoEntregado),
        estado: "CERRADO",
        cerradoPor: par.asesorId,
        cerradoEn,
        creadoEn: cerradoEn,
        actualizadoEn: cerradoEn,
      };
    });
}

let ultima: { hoy: FechaISO; datos: CierreDiario[] } | undefined;

/** Entrega copias: quien las recibe puede guardarlas sin tocar la caché. */
export function semillaCierresDiarios(hoy: FechaISO): CierreDiario[] {
  if (ultima?.hoy !== hoy) {
    ultima = { hoy, datos: construir(hoy) };
  }
  return ultima.datos.map((fila) => ({ ...fila, esperado: { ...fila.esperado } }));
}
