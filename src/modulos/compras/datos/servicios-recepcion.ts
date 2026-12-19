import { registrarEvento } from "@/nucleo/auditoria/bitacora";
import { contextoDatos } from "@/nucleo/datos/contexto";
import { ErrorDeNegocio } from "@/nucleo/tipos";

import { validarRecepcion } from "../dominio/compras";
import { costeoDeRecepcion, validarGastos, type GastoDeCosteo } from "../dominio/costeo";
import {
  expedienteDeRecepcion,
  transicionDeRecepcion,
  type ExpedienteDeRecepcion,
} from "../dominio/recepciones";
import type { LineaRecepcion, OrdenCompra } from "../dominio/tipos";
import { repoOrdenesCompra, repoRecepciones } from "./repositorios";
import { repoExpedientesDeRecepcion } from "./repositorios-abasto";
import { recibirOrden } from "./servicios";

/*
 * Recepción de mercancía con estatus (decisiones 9 y 10 del sub-plan 10b):
 * precaptura (no mueve inventario), captura (la de siempre, con
 * `recibirOrden`) y costeo (un dato de la recepción: no cambia la orden, la
 * cuenta por pagar ni el kardex). No consultan permisos (decisión 17).
 */

const MENSAJE_SIN_SUCURSAL = "Selecciona una sucursal para operar.";
const ETIQUETA_EXPEDIENTES = "Expedientes de recepción";

function sucursalActiva(): string {
  const { sucursalActivaId } = contextoDatos();
  if (sucursalActivaId === null) {
    throw new ErrorDeNegocio(MENSAJE_SIN_SUCURSAL);
  }
  return sucursalActivaId;
}

async function ordenDe(ordenId: string): Promise<OrdenCompra> {
  const orden = await repoOrdenesCompra.obtener(ordenId);
  if (!orden) {
    throw new ErrorDeNegocio(
      "No se encontró la orden de compra. Puede que sea de otra sucursal.",
    );
  }
  return orden;
}

async function expedienteDe(id: string): Promise<ExpedienteDeRecepcion> {
  const expediente = await repoExpedientesDeRecepcion.obtener(id);
  if (!expediente) {
    throw new ErrorDeNegocio(
      "No se encontró la precaptura. Puede que sea de otra sucursal.",
    );
  }
  return expediente;
}

async function registrarEstado(
  orden: Pick<OrdenCompra, "folio">,
  entidadId: string,
  descripcion: string,
): Promise<void> {
  await registrarEvento({
    accion: "ESTADO",
    coleccion: repoExpedientesDeRecepcion.coleccion,
    etiqueta: ETIQUETA_EXPEDIENTES,
    entidadId,
    descripcion: `Recepción de la orden ${orden.folio}: ${descripcion}`,
  });
}

/** Anota lo que llegó sin mover el inventario: un expediente `PRECAPTURADO` con la sucursal de la orden. */
export async function precapturarRecepcion(
  ordenId: string,
  lineas: readonly LineaRecepcion[],
  notas?: string,
): Promise<ExpedienteDeRecepcion> {
  sucursalActiva();
  const orden = await ordenDe(ordenId);
  if (orden.cancelada) {
    throw new ErrorDeNegocio("La orden está cancelada: no se recibe.");
  }
  const efectivas = validarRecepcion(orden, lineas);
  const { ahora, usuarioId } = contextoDatos();
  const nota = notas?.trim();
  const expediente = await repoExpedientesDeRecepcion.crear({
    ordenId: orden.id,
    almacenId: orden.almacenId,
    estatus: "PRECAPTURADO",
    lineas: efectivas,
    ...(nota ? { notas: nota } : {}),
    precapturadoEn: ahora,
    precapturadoPor: usuarioId,
    gastos: [],
    sucursalId: orden.sucursalId,
  });
  await registrarEstado(orden, expediente.id, "precapturada");
  return expediente;
}

/**
 * Aplica una precaptura con `recibirOrden` (crea la recepción y las entradas
 * de inventario al costo de la orden) y la deja `CAPTURADO`. Si la recepción
 * falla, la precaptura sigue como estaba.
 */
export async function capturarRecepcion(
  expedienteId: string,
): Promise<ExpedienteDeRecepcion> {
  sucursalActiva();
  const expediente = await expedienteDe(expedienteId);
  transicionDeRecepcion(expediente.estatus, "CAPTURADO");
  const orden = await ordenDe(expediente.ordenId);
  const lineas = validarRecepcion(orden, expediente.lineas);
  const { recepcion } = await recibirOrden(orden.id, {
    lineas,
    ...(expediente.notas ? { notas: expediente.notas } : {}),
  });
  const capturado = await repoExpedientesDeRecepcion.actualizar(expediente.id, {
    estatus: "CAPTURADO",
    recepcionId: recepcion.id,
    capturadoEn: contextoDatos().ahora,
  });
  await registrarEstado(orden, expediente.id, "capturada; el inventario ya la tiene");
  return capturado;
}

/** Descarta una precaptura; solo mientras no se haya capturado. */
export async function cancelarPrecaptura(expedienteId: string): Promise<void> {
  sucursalActiva();
  const expediente = await expedienteDe(expedienteId);
  if (expediente.estatus !== "PRECAPTURADO") {
    throw new ErrorDeNegocio("Solo se cancela una recepción precapturada.");
  }
  const orden = await ordenDe(expediente.ordenId);
  await repoExpedientesDeRecepcion.eliminar(expediente.id);
  await registrarEstado(orden, expediente.id, "precaptura cancelada");
}

/**
 * Costea una recepción capturada: reparte los gastos entre sus líneas y la
 * deja `COSTEADO`. Crea el expediente si la recepción no lo tiene. No
 * modifica la orden, la recepción ni el inventario; no se vuelve a costear.
 */
export async function costearRecepcion(
  recepcionId: string,
  gastos: readonly GastoDeCosteo[],
): Promise<ExpedienteDeRecepcion> {
  sucursalActiva();
  const recepcion = await repoRecepciones.obtener(recepcionId);
  if (!recepcion) {
    throw new ErrorDeNegocio(
      "No se encontró la recepción. Puede que sea de otra sucursal.",
    );
  }
  const orden = await ordenDe(recepcion.ordenId);
  const expediente = expedienteDeRecepcion(
    recepcion.id,
    await repoExpedientesDeRecepcion.listarTodas(),
  );
  const validos = validarGastos(gastos);
  transicionDeRecepcion(expediente?.estatus ?? "CAPTURADO", "COSTEADO", validos);
  const { ahora, usuarioId } = contextoDatos();
  const costeado = {
    estatus: "COSTEADO" as const,
    gastos: validos,
    costeo: costeoDeRecepcion(orden, recepcion, validos),
    costeadoEn: ahora,
    costeadoPor: usuarioId,
  };
  const guardado = expediente
    ? await repoExpedientesDeRecepcion.actualizar(expediente.id, costeado)
    : await repoExpedientesDeRecepcion.crear({
        ...costeado,
        ordenId: orden.id,
        almacenId: recepcion.almacenId,
        recepcionId: recepcion.id,
        lineas: recepcion.lineas.map((l) => ({ ...l })),
        capturadoEn: recepcion.creadoEn,
        sucursalId: recepcion.sucursalId,
      });
  await registrarEstado(orden, guardado.id, "costeada");
  return guardado;
}
