import { contextoDatos } from "@/nucleo/datos/contexto";
import { anioDe } from "@/nucleo/fechas";
import { siguienteFolio } from "@/nucleo/folios";
import { ErrorDeNegocio } from "@/nucleo/tipos";

import {
  MENSAJE_FRACCION_INVALIDA,
  MENSAJE_PEDIMENTO_INVALIDO,
  PREFIJO_FOLIO_EXPEDIENTE,
  documentosEnBlanco,
  formatearFraccion,
  formatearPedimento,
  type Posibilidad,
  puedeLiberar,
  puedeMarcar,
  puedeModificar,
  validarFraccion,
  validarPedimento,
} from "../dominio/expedientes";
import type { ExpedienteAduanal, TipoDeDocumentoAduanal } from "../dominio/tipos";
import { repoEmbarques, repoExpedientes } from "./repositorios";

/*
 * Servicios de expedientes aduanales (decisiones 8 y 20 del sub-plan 15).
 * No consultan permisos: los aplican las pantallas.
 */

export interface EntradaExpediente {
  embarqueId: string;
  agenteAduanal: string;
}

/** Lo que acompaña a marcar o desmarcar un documento. */
export interface DatosDeDocumento {
  recibido: boolean;
  /** Solo al marcar el pedimento: su número. */
  pedimento?: string;
  /** Solo al marcar la clasificación: la fracción arancelaria. */
  fraccionArancelaria?: string;
}

async function expedienteExistente(id: string): Promise<ExpedienteAduanal> {
  const expediente = await repoExpedientes.obtener(id);
  if (!expediente) {
    throw new ErrorDeNegocio(
      "No se encontró el expediente. Puede que sea de otra sucursal.",
    );
  }
  return expediente;
}

function exigir(posible: Posibilidad): void {
  if (!posible.puede) {
    throw new ErrorDeNegocio(posible.motivo);
  }
}

/** Uno por embarque, en la sucursal del embarque, con el checklist en blanco; no sobre un cerrado. */
export async function abrirExpediente(
  entrada: EntradaExpediente,
): Promise<ExpedienteAduanal> {
  const embarque = await repoEmbarques.obtener(entrada.embarqueId);
  if (!embarque) {
    throw new ErrorDeNegocio(
      "No se encontró el embarque. Puede que sea de otra sucursal.",
    );
  }
  if (embarque.estado === "CERRADO") {
    throw new ErrorDeNegocio(
      `El embarque ${embarque.referencia} está cerrado: ya no se le abre expediente.`,
    );
  }
  const agenteAduanal = entrada.agenteAduanal.trim();
  if (agenteAduanal === "") {
    throw new ErrorDeNegocio("Escribe el agente aduanal.");
  }
  const todos = await repoExpedientes.listarTodas();
  const previo = todos.find((x) => x.embarqueId === embarque.id);
  if (previo) {
    throw new ErrorDeNegocio(
      `El embarque ${embarque.referencia} ya tiene el expediente ${previo.referencia}.`,
    );
  }
  return repoExpedientes.crear({
    sucursalId: embarque.sucursalId,
    referencia: siguienteFolio(
      PREFIJO_FOLIO_EXPEDIENTE,
      todos.map((x) => x.referencia),
      anioDe(contextoDatos().hoy),
    ),
    embarqueId: embarque.id,
    agenteAduanal,
    mercanciaDescrita: embarque.mercancia,
    documentos: documentosEnBlanco(),
  });
}

/**
 * Marca un documento como recibido hoy o lo desmarca. Marcar el pedimento
 * guarda su número y marcar la clasificación, su fracción, ya validados.
 */
export async function marcarDocumento(
  expedienteId: string,
  tipo: TipoDeDocumentoAduanal,
  datos: DatosDeDocumento,
): Promise<ExpedienteAduanal> {
  const expediente = await expedienteExistente(expedienteId);
  exigir(puedeModificar(expediente));
  const cambios: Partial<ExpedienteAduanal> = {};
  if (tipo === "PEDIMENTO" && datos.pedimento !== undefined) {
    if (!validarPedimento(datos.pedimento)) {
      throw new ErrorDeNegocio(MENSAJE_PEDIMENTO_INVALIDO);
    }
    cambios.pedimento = formatearPedimento(datos.pedimento);
  }
  if (tipo === "CLASIFICACION_ARANCELARIA" && datos.fraccionArancelaria !== undefined) {
    if (!validarFraccion(datos.fraccionArancelaria)) {
      throw new ErrorDeNegocio(MENSAJE_FRACCION_INVALIDA);
    }
    cambios.fraccionArancelaria = formatearFraccion(datos.fraccionArancelaria);
  }
  if (datos.recibido) {
    exigir(puedeMarcar({ ...expediente, ...cambios }, tipo));
  }
  const { hoy } = contextoDatos();
  return repoExpedientes.actualizar(expediente.id, {
    ...cambios,
    documentos: expediente.documentos.map((d) =>
      d.tipo !== tipo ? d : datos.recibido ? { tipo, recibidoEn: hoy } : { tipo },
    ),
  });
}

/** Libera el expediente con el checklist completo: pone `liberadoEn`. */
export async function liberarExpediente(
  expedienteId: string,
): Promise<ExpedienteAduanal> {
  const expediente = await expedienteExistente(expedienteId);
  exigir(puedeLiberar(expediente));
  return repoExpedientes.actualizar(expediente.id, { liberadoEn: contextoDatos().hoy });
}
