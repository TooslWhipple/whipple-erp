import { diferenciaEnMinutos } from "../../dominio/horario";
import { TOLERANCIA_ETA_MINUTOS } from "../../dominio/monitor";
import type { HoraDelDia, RutaDeReparto } from "../../dominio/tipos";

/*
 * Indicadores de reparto (decisión 13 del sub-plan 11b; los lee el tablero
 * operativo del 17). Una entrega es a tiempo si llegó a más tardar
 * `TOLERANCIA_ETA_MINUTOS` después de su llegada planeada.
 */

export interface IndicadoresDeReparto {
  entregas: number;
  aTiempo: number;
}

/** Paradas entregadas de la ruta y cuántas llegaron a tiempo; `llegadasPlaneadas` va en su orden. */
export function entregasATiempo(
  ruta: Pick<RutaDeReparto, "paradas">,
  llegadasPlaneadas: readonly HoraDelDia[],
): IndicadoresDeReparto {
  let entregas = 0;
  let aTiempo = 0;
  ruta.paradas.forEach((parada, i) => {
    if (parada.estado !== "ENTREGADA") return;
    entregas += 1;
    const planeada = llegadasPlaneadas[i];
    if (
      planeada &&
      parada.llegadaReal &&
      diferenciaEnMinutos(planeada, parada.llegadaReal) <= TOLERANCIA_ETA_MINUTOS
    ) {
      aTiempo += 1;
    }
  });
  return { entregas, aTiempo };
}
