import { registrarEvento } from "@/nucleo/auditoria/bitacora";
import type { ArchivoAdjunto } from "@/nucleo/archivos";
import { contextoDatos } from "@/nucleo/datos/contexto";
import { ErrorDeNegocio } from "@/nucleo/tipos";

import {
  estadoDeLlegada,
  pasoActual,
  puedeConfirmar,
  type DocumentoDeLlegada,
  type LlegadaDeOrden,
} from "../dominio/llegadas";
import { pedidoAbierto } from "../dominio/pedidos";
import { repoOrdenesCompra } from "./repositorios";
import { repoLlegadas } from "./repositorios-abasto";

/*
 * Recepción con documentos (decisiones 12 y 13 del sub-plan 10b): la hora de
 * llegada de una orden y las fotos de su guía y sus permisos. Las fotos las
 * sube y borra `GaleriaEvidencia`; aquí solo se ligan a la llegada. No
 * consultan permisos (decisión 17).
 */

const MENSAJE_SIN_SUCURSAL = "Selecciona una sucursal para operar.";
const ETIQUETA_LLEGADAS = "Llegadas de órdenes";
const CAMPO_DOCUMENTO: Record<DocumentoDeLlegada, "fotosGuia" | "fotosPermisos"> = {
  GUIA: "fotosGuia",
  PERMISOS: "fotosPermisos",
};

function sucursalActiva(): string {
  const { sucursalActivaId } = contextoDatos();
  if (sucursalActivaId === null) {
    throw new ErrorDeNegocio(MENSAJE_SIN_SUCURSAL);
  }
  return sucursalActivaId;
}

async function llegadaDe(id: string): Promise<LlegadaDeOrden> {
  const llegada = await repoLlegadas.obtener(id);
  if (!llegada) {
    throw new ErrorDeNegocio(
      "No se encontró la llegada. Puede que sea de otra sucursal.",
    );
  }
  return llegada;
}

/** Una llegada que se puede editar: todavía sin confirmar. */
async function llegadaAbierta(id: string): Promise<LlegadaDeOrden> {
  const llegada = await llegadaDe(id);
  if (estadoDeLlegada(llegada) === "CONFIRMADA") {
    throw new ErrorDeNegocio("La llegada ya está confirmada: reábrela para cambiarla.");
  }
  return llegada;
}

async function registrarEstado(
  llegada: LlegadaDeOrden,
  descripcion: string,
): Promise<void> {
  await registrarEvento({
    accion: "ESTADO",
    coleccion: repoLlegadas.coleccion,
    etiqueta: ETIQUETA_LLEGADAS,
    entidadId: llegada.id,
    descripcion: `Llegada de la orden ${llegada.ordenId}: ${descripcion}`,
  });
}

/** Marca la llegada de una orden abierta con la hora actual y la sucursal de la orden. */
export async function marcarLlegada(ordenId: string): Promise<LlegadaDeOrden> {
  sucursalActiva();
  const orden = await repoOrdenesCompra.obtener(ordenId);
  if (!orden) {
    throw new ErrorDeNegocio(
      "No se encontró la orden de compra. Puede que sea de otra sucursal.",
    );
  }
  if (!pedidoAbierto(orden)) {
    throw new ErrorDeNegocio(
      orden.cancelada
        ? `La orden ${orden.folio} está cancelada: no se espera su llegada.`
        : `La orden ${orden.folio} ya se recibió completa.`,
    );
  }
  if ((await repoLlegadas.listarTodas()).some((l) => l.ordenId === orden.id)) {
    throw new ErrorDeNegocio(`La llegada de la orden ${orden.folio} ya está marcada.`);
  }
  const { ahora, usuarioId } = contextoDatos();
  // El repositorio deja el evento de alta en la bitácora.
  return repoLlegadas.crear({
    ordenId: orden.id,
    llegoEn: ahora,
    registradaPor: usuarioId,
    fotosGuia: [],
    fotosPermisos: [],
    permisosNoAplican: false,
    sucursalId: orden.sucursalId,
  });
}

/** Liga una foto de la guía o de los permisos a la llegada. */
export async function agregarDocumentoDeLlegada(
  llegadaId: string,
  tipo: DocumentoDeLlegada,
  adjunto: ArchivoAdjunto,
): Promise<LlegadaDeOrden> {
  sucursalActiva();
  const llegada = await llegadaAbierta(llegadaId);
  const campo = CAMPO_DOCUMENTO[tipo];
  const actualizada = await repoLlegadas.actualizar(llegada.id, {
    [campo]: [...llegada[campo], adjunto],
  });
  await registrarEstado(
    llegada,
    `${tipo === "GUIA" ? "foto de guía" : "foto de permisos"} agregada`,
  );
  return actualizada;
}

/** Quita una foto de la llegada; el archivo lo borra la galería que lo subió. */
export async function quitarDocumentoDeLlegada(
  llegadaId: string,
  tipo: DocumentoDeLlegada,
  adjuntoId: string,
): Promise<LlegadaDeOrden> {
  sucursalActiva();
  const llegada = await llegadaAbierta(llegadaId);
  const campo = CAMPO_DOCUMENTO[tipo];
  const actualizada = await repoLlegadas.actualizar(llegada.id, {
    [campo]: llegada[campo].filter((a) => a.id !== adjuntoId),
  });
  await registrarEstado(
    llegada,
    `${tipo === "GUIA" ? "foto de guía" : "foto de permisos"} quitada`,
  );
  return actualizada;
}

/** Marca (o desmarca) que la mercancía no lleva permisos. */
export async function marcarPermisosNoAplican(
  llegadaId: string,
  valor: boolean,
): Promise<LlegadaDeOrden> {
  sucursalActiva();
  const llegada = await llegadaAbierta(llegadaId);
  const actualizada = await repoLlegadas.actualizar(llegada.id, {
    permisosNoAplican: valor,
  });
  await registrarEstado(llegada, valor ? "permisos no aplican" : "permisos requeridos");
  return actualizada;
}

/** Confirma la llegada: con hora marcada, al menos una guía y permisos o «no aplican». */
export async function confirmarLlegada(llegadaId: string): Promise<LlegadaDeOrden> {
  sucursalActiva();
  const llegada = await llegadaAbierta(llegadaId);
  if (!puedeConfirmar(llegada)) {
    throw new ErrorDeNegocio(
      pasoActual(llegada) === 2
        ? "Sube al menos una foto de la guía para confirmar la llegada."
        : "Sube la foto de los permisos o marca que no aplican.",
    );
  }
  const { ahora, usuarioId } = contextoDatos();
  const confirmada = await repoLlegadas.actualizar(llegada.id, {
    confirmadaEn: ahora,
    confirmadaPor: usuarioId,
  });
  await registrarEstado(llegada, "confirmada");
  return confirmada;
}

/** Vuelve a abrir una llegada confirmada para corregir sus documentos. */
export async function reabrirLlegada(llegadaId: string): Promise<LlegadaDeOrden> {
  sucursalActiva();
  const llegada = await llegadaDe(llegadaId);
  if (estadoDeLlegada(llegada) !== "CONFIRMADA") {
    throw new ErrorDeNegocio("Solo se reabre una llegada confirmada.");
  }
  const reabierta = await repoLlegadas.actualizar(llegada.id, {
    confirmadaEn: undefined,
    confirmadaPor: undefined,
  });
  await registrarEstado(llegada, "reabierta");
  return reabierta;
}
