import type { CasoDeServicio } from "@/modulos/inmuebles";

import type { CasoDelCliente } from "./tipos";

/*
 * Lo que el cliente ve de sus casos (decisiones 15 y 23): el caso y sus hitos
 * con fecha; nunca la bitácora, los textos de atención, la prioridad interna,
 * la orden de mantenimiento ni quién atendió.
 */

/** Los hitos del caso en orden: recibido, en atención, resuelto y cerrado. */
function hitosDe(caso: CasoDeServicio): CasoDelCliente["hitos"] {
  const hitos: CasoDelCliente["hitos"] = [{ estatus: "RECIBIDO", fecha: caso.abiertoEl }];
  if (caso.primeraRespuestaEl) {
    hitos.push({ estatus: "EN_ATENCION", fecha: caso.primeraRespuestaEl });
  }
  if (caso.resueltoEl) hitos.push({ estatus: "RESUELTO", fecha: caso.resueltoEl });
  if (caso.cerradoEl) hitos.push({ estatus: "CERRADO", fecha: caso.cerradoEl });
  return hitos;
}

/** Los casos del cliente como proyección, del más reciente al más antiguo. */
export function casosDelCliente(
  clienteId: string,
  casos: readonly CasoDeServicio[],
): CasoDelCliente[] {
  return casos
    .filter((caso) => caso.clienteId === clienteId)
    .toSorted((a, b) => b.abiertoEl.localeCompare(a.abiertoEl))
    .map((caso) => ({
      id: caso.id,
      folio: caso.folio,
      plazaId: caso.plazaId,
      ...(caso.localId ? { localId: caso.localId } : {}),
      tipo: caso.tipo,
      estatus: caso.estatus,
      ...(caso.calificacion !== undefined ? { calificacion: caso.calificacion } : {}),
      abiertoEl: caso.abiertoEl,
      hitos: hitosDe(caso),
    }));
}
