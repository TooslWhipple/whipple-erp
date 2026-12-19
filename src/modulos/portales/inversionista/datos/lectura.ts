import { ErrorDeNegocio, type FechaISO } from "@/nucleo/tipos";

import { aportadoAcumuladoPorTrimestre } from "../dominio/posicion";
import type { DatosDelPortalInversionista } from "../dominio/tipos";
import {
  repoCompromisos,
  repoFondos,
  repoInversionistas,
  repoMovimientosDeCapital,
  repoReportesDeFondo,
} from "./repositorios";

/*
 * Lectura del portal de inversionistas (decisión 5 del sub-plan 20): todo
 * con `listarTodas`, recortado al inversionista antes de llegar a las
 * pantallas. Deja fuera lo posterior a `hoy`.
 */
export async function leerDatosDelPortalInversionista(
  inversionistaId: string,
  hoy: FechaISO,
): Promise<DatosDelPortalInversionista> {
  const [inversionista, compromisos, fondos, movimientos, reportes] = await Promise.all([
    repoInversionistas.obtener(inversionistaId),
    repoCompromisos.listarTodas(),
    repoFondos.listarTodas(),
    repoMovimientosDeCapital.listarTodas(),
    repoReportesDeFondo.listarTodas(),
  ]);
  if (!inversionista?.activo) {
    throw new ErrorDeNegocio("Tu ficha de inversionista ya no está disponible.");
  }
  const suyos = compromisos.filter((c) => c.inversionistaId === inversionistaId);
  const idsDeFondos = new Set(suyos.map((c) => c.fondoId));
  return {
    inversionista,
    fondos: fondos.filter((f) => idsDeFondos.has(f.id)),
    compromisos: suyos,
    movimientos: movimientos.filter(
      (m) => m.inversionistaId === inversionistaId && m.fecha <= hoy,
    ),
    reportes: reportes.filter((r) => idsDeFondos.has(r.fondoId) && r.fechaDeCorte <= hoy),
    aportadoDelFondo: Object.fromEntries(
      [...idsDeFondos].map((fondoId) => [
        fondoId,
        aportadoAcumuladoPorTrimestre(
          movimientos.filter((m) => m.fondoId === fondoId),
          hoy,
        ),
      ]),
    ),
  };
}
