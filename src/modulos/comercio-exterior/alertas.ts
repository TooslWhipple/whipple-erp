import type { Alerta } from "@/nucleo/alertas/tipos";
import { contextoDatos } from "@/nucleo/datos/contexto";
import type { FechaISO } from "@/nucleo/tipos";

import {
  ETIQUETA_REGLA_DE_EMBARQUE,
  REGLA_ADUANA_DETENIDA,
  alertaDeEmbarque,
} from "./dominio/embarques";
import { ETIQUETA_ESTADO_EXPEDIENTE, estadoDeExpediente } from "./dominio/expedientes";
import type { Embarque, ExpedienteAduanal } from "./dominio/tipos";

/*
 * Alertas de comercio exterior (decisión 11 del sub-plan 15): ETA vencida
 * antes de llegar a puerto y embarque detenido en aduana. La regla es la
 * misma que pinta el ícono de la tabla (`alertaDeEmbarque`); llevan al
 * embarque y las ve quien ve la pantalla de embarques.
 */

const PERMISO_EMBARQUES = "comercio-exterior.embarques.ver";

/** Lo que agrega la alerta de aduana sobre el expediente del embarque. */
function notaDeExpediente(expediente: ExpedienteAduanal | undefined): string {
  if (!expediente) return " Aún no tiene expediente aduanal.";
  const estado = estadoDeExpediente(expediente);
  return estado === "EN_INTEGRACION"
    ? ` El expediente ${expediente.referencia} sigue incompleto.`
    : ` El expediente ${expediente.referencia} está ${ETIQUETA_ESTADO_EXPEDIENTE[estado].toLowerCase()}.`;
}

/** Una alerta por cada embarque al que `alertaDeEmbarque` le da una. */
export function alertasDeEmbarques(
  embarques: readonly Embarque[],
  expedientes: readonly ExpedienteAduanal[],
  hoy: FechaISO,
): Alerta[] {
  return embarques.flatMap((embarque): Alerta[] => {
    const alerta = alertaDeEmbarque(embarque, hoy);
    if (!alerta) return [];
    const detalle =
      alerta.regla === REGLA_ADUANA_DETENIDA
        ? `${alerta.detalle}${notaDeExpediente(expedientes.find((x) => x.embarqueId === embarque.id))}`
        : alerta.detalle;
    return [
      {
        id: `${alerta.regla}:${embarque.id}`,
        regla: alerta.regla,
        etiquetaRegla: ETIQUETA_REGLA_DE_EMBARQUE[alerta.regla],
        modulo: "comercio-exterior",
        severidad: alerta.severidad,
        titulo:
          alerta.regla === REGLA_ADUANA_DETENIDA
            ? `${embarque.referencia} detenido en aduana en ${embarque.puertoDestino}`
            : `${embarque.referencia} con la ETA vencida`,
        detalle,
        fecha: hoy,
        ruta: `/comercio-exterior/embarques?id=${embarque.id}`,
        permiso: PERMISO_EMBARQUES,
        sucursalId: embarque.sucursalId,
      },
    ];
  });
}

/** Las alertas de todas las sucursales; es lo que carga el manifiesto. */
export async function alertasDeComercioExterior(): Promise<Alerta[]> {
  const { repoEmbarques, repoExpedientes } = await import("./datos/repositorios");
  const [embarques, expedientes] = await Promise.all([
    repoEmbarques.listarTodas(),
    repoExpedientes.listarTodas(),
  ]);
  return alertasDeEmbarques(embarques, expedientes, contextoDatos().hoy);
}
