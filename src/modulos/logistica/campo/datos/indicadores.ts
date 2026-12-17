import type { FechaISO } from "@/nucleo/tipos";

import { repoRutas } from "../../datos/repositorios";
import { llegadasPlaneadasDe, ubicacionDeSucursalSiExiste } from "../../datos/ubicacion";
import { entregasATiempo, type IndicadoresDeReparto } from "../dominio/indicadores";

/**
 * Entregas y entregas a tiempo del periodo (decisión 13 del sub-plan 11b): las
 * rutas de reparto no canceladas de todas las sucursales con fecha entre
 * `desde` y `hasta`. Una ruta de una sucursal sin ubicación no tiene horario
 * planeado: sus entregas cuentan, pero ninguna como a tiempo.
 */
export async function indicadoresDeReparto(
  desde: FechaISO,
  hasta: FechaISO,
): Promise<IndicadoresDeReparto> {
  const rutas = (await repoRutas.listarTodas()).filter(
    (r) =>
      r.tipo === "REPARTO" &&
      r.estado !== "CANCELADA" &&
      r.fecha >= desde &&
      r.fecha <= hasta,
  );
  return rutas.reduce<IndicadoresDeReparto>(
    (total, ruta) => {
      const llegadas = ubicacionDeSucursalSiExiste(ruta.sucursalId)
        ? llegadasPlaneadasDe(ruta)
        : [];
      const deRuta = entregasATiempo(ruta, llegadas);
      return {
        entregas: total.entregas + deRuta.entregas,
        aTiempo: total.aTiempo + deRuta.aTiempo,
      };
    },
    { entregas: 0, aTiempo: 0 },
  );
}
