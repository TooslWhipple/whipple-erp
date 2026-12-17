import {
  registrarEnvioEntreSucursales,
  registrarRecepcionEntreSucursales,
  repoAlmacenes,
} from "@/modulos/inventario";
import { registrarEvento } from "@/nucleo/auditoria/bitacora";
import { contextoDatos } from "@/nucleo/datos/contexto";
import { anioDe } from "@/nucleo/fechas";
import { siguienteFolio } from "@/nucleo/folios";
import { formatCantidad } from "@/nucleo/formato";
import { ErrorDeNegocio } from "@/nucleo/tipos";

import type { TraspasoEntreSucursales } from "../dominio/tipos";
import { almacenDeMostrador } from "../dominio/venta";
import { repoTraspasos } from "./repositorios";

/*
 * Traspasos entre tiendas (decisiones 15 y 16 del sub-plan 14): envía quien
 * está en la sucursal de origen y recibe quien está en la de destino; la
 * mercancía sale y entra por el almacén de mostrador de cada una.
 */

export const SERIE_TRASPASO = "TSU";

async function almacenDeMostradorDe(sucursalId: string) {
  const almacen = almacenDeMostrador(await repoAlmacenes.listarTodas(), sucursalId);
  if (!almacen) {
    throw new ErrorDeNegocio("La sucursal no tiene un almacén activo para el traspaso.");
  }
  return almacen;
}

function registrarEstado(traspaso: TraspasoEntreSucursales, descripcion: string) {
  return registrarEvento({
    accion: "ESTADO",
    coleccion: repoTraspasos.coleccion,
    etiqueta: "Traspasos entre sucursales",
    entidadId: traspaso.id,
    descripcion,
  });
}

/** Envía mercancía de la sucursal activa a otra: la salida de origen y el traspaso en tránsito. */
export async function enviarTraspaso(entrada: {
  productoId: string;
  sucursalDestinoId: string;
  cantidad: number;
}): Promise<TraspasoEntreSucursales> {
  const { sucursalActivaId, hoy, ahora, usuarioId } = contextoDatos();
  if (sucursalActivaId === null) {
    throw new ErrorDeNegocio("Selecciona la sucursal de origen para enviar.");
  }
  if (entrada.sucursalDestinoId === sucursalActivaId) {
    throw new ErrorDeNegocio("El destino debe ser otra sucursal.");
  }
  const origen = await almacenDeMostradorDe(sucursalActivaId);
  const destino = await almacenDeMostradorDe(entrada.sucursalDestinoId);
  const folio = siguienteFolio(
    SERIE_TRASPASO,
    (await repoTraspasos.listarTodas()).map((traspaso) => traspaso.folio),
    anioDe(hoy),
  );
  const salida = await registrarEnvioEntreSucursales({
    productoId: entrada.productoId,
    almacenOrigenId: origen.id,
    almacenDestinoId: destino.id,
    cantidad: entrada.cantidad,
    referencia: folio,
  });
  const traspaso = await repoTraspasos.crear({
    folio,
    productoId: entrada.productoId,
    cantidad: salida.cantidad,
    costoUnitario: salida.costoUnitario,
    sucursalOrigenId: sucursalActivaId,
    sucursalDestinoId: entrada.sucursalDestinoId,
    almacenOrigenId: origen.id,
    almacenDestinoId: destino.id,
    estado: "EN_TRANSITO",
    enviadoEn: ahora,
    enviadoPor: usuarioId,
  });
  await registrarEstado(
    traspaso,
    `${folio} enviado: ${formatCantidad(traspaso.cantidad, "pieza", "piezas")}`,
  );
  return traspaso;
}

/** Recibe en la sucursal activa un traspaso en tránsito hacia ella, al costo con que salió. */
export async function recibirTraspaso(id: string): Promise<TraspasoEntreSucursales> {
  const { sucursalActivaId, ahora } = contextoDatos();
  const traspaso = await repoTraspasos.obtener(id);
  if (!traspaso) {
    throw new ErrorDeNegocio("No se encontró el traspaso.");
  }
  if (traspaso.sucursalDestinoId !== sucursalActivaId) {
    throw new ErrorDeNegocio("Solo lo recibe la sucursal de destino.");
  }
  if (traspaso.estado !== "EN_TRANSITO") {
    throw new ErrorDeNegocio("El traspaso ya se recibió.");
  }
  await registrarRecepcionEntreSucursales({
    productoId: traspaso.productoId,
    almacenOrigenId: traspaso.almacenOrigenId,
    almacenDestinoId: traspaso.almacenDestinoId,
    cantidad: traspaso.cantidad,
    referencia: traspaso.folio,
    costoUnitario: traspaso.costoUnitario,
  });
  const recibido = await repoTraspasos.actualizar(traspaso.id, {
    estado: "RECIBIDO",
    recibidoEn: ahora,
  });
  await registrarEstado(recibido, `${recibido.folio} recibido`);
  return recibido;
}
