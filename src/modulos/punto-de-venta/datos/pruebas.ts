import { conContextoDatos } from "@/nucleo/datos/contexto";

import { turnoAbiertoDe } from "../dominio/caja";
import { repoSesiones } from "./repositorios";
import { cerrarCaja } from "./servicios-caja";

/** Solo para pruebas: corta el turno que la semilla deja abierto, para partir de la caja cerrada. */
export async function cortarTurnoSembrado(cajeroId: string): Promise<void> {
  const turno = turnoAbiertoDe(await repoSesiones.listarTodas(), cajeroId);
  if (!turno) throw new Error(`La semilla no trae un turno abierto de ${cajeroId}.`);
  await conContextoDatos({ sucursalActivaId: turno.sucursalId }, () =>
    cerrarCaja({ sesionId: turno.id, conteo: { piezas: {}, dolares: 0 } }),
  );
}
