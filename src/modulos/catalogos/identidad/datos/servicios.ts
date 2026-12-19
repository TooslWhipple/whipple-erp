import { registrarEvento } from "@/nucleo/auditoria/bitacora";
import { contextoDatos } from "@/nucleo/datos/contexto";
import { ErrorDeNegocio } from "@/nucleo/tipos";

import { repoClientes } from "../../datos/repositorios";
import type {
  DecisionDeCruce,
  IdentidadDeCliente,
  RegistroDeFuente,
} from "../dominio/coincidencia";
import { siguienteUni } from "../dominio/identidad";
import { repoFuentesDeCliente, repoIdentidades } from "./repositorios";

/*
 * Resolver la cola de identidad (decisión 8 del sub-plan 08 del catálogo 88).
 * Unir solo vincula: guarda la decisión con el cliente, quién y cuándo, y no
 * cambia ni borra al cliente. «No es el mismo» descarta el registro completo.
 */

async function registroSinDecision(registroId: string): Promise<RegistroDeFuente> {
  const registro = await repoFuentesDeCliente.obtener(registroId);
  if (!registro) {
    throw new ErrorDeNegocio("No se encontró el registro de la fuente.");
  }
  if (registro.decision) {
    throw new ErrorDeNegocio("Este registro ya se revisó.");
  }
  return registro;
}

function decision(tipo: DecisionDeCruce["tipo"], clienteId?: string): DecisionDeCruce {
  const { usuarioId, ahora } = contextoDatos();
  return {
    tipo,
    ...(clienteId === undefined ? {} : { clienteId }),
    decididoPor: usuarioId,
    decididoEn: ahora,
  };
}

/** «Es el mismo»: vincula el registro con el cliente. */
export async function unirRegistro(
  registroId: string,
  clienteId: string,
): Promise<RegistroDeFuente> {
  const registro = await registroSinDecision(registroId);
  const cliente = await repoClientes.obtener(clienteId);
  if (!cliente) {
    throw new ErrorDeNegocio("No se encontró el cliente.");
  }
  const actualizado = await repoFuentesDeCliente.actualizar(registroId, {
    decision: decision("UNIDO", clienteId),
  });
  await registrarEvento({
    accion: "ESTADO",
    coleccion: repoFuentesDeCliente.coleccion,
    etiqueta: "Fuentes de clientes",
    entidadId: registroId,
    descripcion: `${registro.nombre} se vinculó con ${cliente.nombre}`,
  });
  return actualizado;
}

/** «No es el mismo»: el registro deja la cola y no se vuelve a proponer. */
export async function marcarComoDistinto(registroId: string): Promise<RegistroDeFuente> {
  const registro = await registroSinDecision(registroId);
  const actualizado = await repoFuentesDeCliente.actualizar(registroId, {
    decision: decision("DISTINTO"),
  });
  await registrarEvento({
    accion: "ESTADO",
    coleccion: repoFuentesDeCliente.coleccion,
    etiqueta: "Fuentes de clientes",
    entidadId: registroId,
    descripcion: `${registro.nombre} se marcó como distinto a los clientes`,
  });
  return actualizado;
}

/** El `UNI` del cliente: lo crea si aún no tiene uno y no repite el de quien ya lo tiene. */
export async function asegurarIdentidad(clienteId: string): Promise<IdentidadDeCliente> {
  const identidades = await repoIdentidades.listarTodas();
  const existente = identidades.find((identidad) => identidad.clienteId === clienteId);
  if (existente) {
    return existente;
  }
  if (!(await repoClientes.obtener(clienteId))) {
    throw new ErrorDeNegocio("No se encontró el cliente.");
  }
  return repoIdentidades.crear({
    clienteId,
    uni: siguienteUni(identidades.map((identidad) => identidad.uni)),
  });
}
