import { repoProductos, repoProveedores, type Producto } from "@/modulos/catalogos";
import type { ArchivoAdjunto } from "@/nucleo/archivos";
import { registrarEvento } from "@/nucleo/auditoria/bitacora";
import { contextoDatos } from "@/nucleo/datos/contexto";
import { anioDe } from "@/nucleo/fechas";
import { siguienteFolio } from "@/nucleo/folios";
import { formatNumero } from "@/nucleo/formato";
import { enviarMensaje, type MensajeEnviado } from "@/nucleo/mensajeria";
import { ErrorDeNegocio } from "@/nucleo/tipos";

import {
  ETIQUETA_DISPOSICION_DANO,
  ETIQUETA_ESTATUS_DANO,
  ETIQUETA_TIPO_DANO,
  PREFIJO_FOLIO_DANO,
  aplicarTransicion,
  bajaAlFinalizar,
  danoAbierto,
  errorDeCambios,
  errorDeDescuento,
  errorDeTransicion,
  motivoDeBaja,
  type CambiosDeDano,
} from "../dominio/danos";
import { existenciaDe } from "../dominio/existencias";
import type { DanoDeMercancia, EstatusDano, TipoDano } from "../dominio/tipos";
import { repoAlmacenes, repoDanos, repoMovimientosInventario } from "./repositorios";
import { registrarAjuste } from "./servicios";

/*
 * Servicios de mercancía dañada (decisiones 2 a 8). No consultan permisos
 * (decisión 17): los aplican las pantallas; aquí van las reglas del dominio,
 * la bitácora y la baja del inventario al finalizar.
 */

const NO_ENCONTRADO = "No se encontró el daño. Puede que sea de otra sucursal.";
const ETIQUETA_DANOS = "Mercancía dañada";

async function danoDe(id: string): Promise<DanoDeMercancia> {
  const dano = await repoDanos.obtener(id);
  if (!dano) throw new ErrorDeNegocio(NO_ENCONTRADO);
  return dano;
}

async function productoInventariable(id: string): Promise<Producto> {
  const producto = await repoProductos.obtener(id);
  if (!producto) throw new ErrorDeNegocio("No se encontró el producto.");
  if (!producto.inventariable) {
    throw new ErrorDeNegocio(
      `${producto.descripcion} no es inventariable: no lleva existencias.`,
    );
  }
  return producto;
}

async function validarProveedor(proveedorId: string | undefined): Promise<void> {
  if (proveedorId === undefined) return;
  const proveedor = await repoProveedores.obtener(proveedorId);
  if (!proveedor) throw new ErrorDeNegocio("No se encontró el proveedor.");
  if (!proveedor.activo) {
    throw new ErrorDeNegocio(`${proveedor.nombre} está inactivo: elige otro proveedor.`);
  }
}

/** Las piezas dañadas no pueden ser más de las que hay en el almacén. */
async function validarPiezas(
  productoId: string,
  almacenId: string,
  piezas: number,
): Promise<void> {
  const movimientos = (await repoMovimientosInventario.listarTodas()).filter(
    (m) => m.almacenId === almacenId,
  );
  const hay = existenciaDe(movimientos, productoId, almacenId).cantidad;
  if (piezas > hay) {
    throw new ErrorDeNegocio(
      hay <= 0
        ? "No hay existencia de este producto en el almacén."
        : `Solo hay ${formatNumero(hay)} en el almacén: el daño no puede ser de ${formatNumero(piezas)} piezas.`,
    );
  }
}

function exigirPiezasEnteras(cantidad: number): void {
  if (!Number.isInteger(cantidad) || cantidad <= 0) {
    throw new ErrorDeNegocio("Las piezas deben ser un número entero mayor que cero.");
  }
}

async function registrarEstado(
  dano: DanoDeMercancia,
  descripcion: string,
): Promise<void> {
  await registrarEvento({
    accion: "ESTADO",
    coleccion: repoDanos.coleccion,
    etiqueta: ETIQUETA_DANOS,
    entidadId: dano.id,
    descripcion: `${dano.folio}: ${descripcion}`,
  });
}

/* ------------------------------------------------------------------ registro y edición */

/** Lo que se captura al registrar un daño. */
export interface EntradaDano {
  productoId: string;
  almacenId: string;
  cantidad: number;
  tipoDano: TipoDano;
  descripcion: string;
  proveedorId?: string;
}

/**
 * Registra un daño pendiente de evaluar, con el costo del producto en ese
 * momento. No mueve el inventario (decisión 4); sí valida que las piezas no
 * rebasen la existencia del almacén.
 */
export async function registrarDano(entrada: EntradaDano): Promise<DanoDeMercancia> {
  const almacen = await repoAlmacenes.obtener(entrada.almacenId);
  if (!almacen) {
    throw new ErrorDeNegocio(
      "No se encontró el almacén. Puede que sea de otra sucursal.",
    );
  }
  const producto = await productoInventariable(entrada.productoId);
  exigirPiezasEnteras(entrada.cantidad);
  const descripcion = entrada.descripcion.trim();
  if (!descripcion) throw new ErrorDeNegocio("Describe el daño.");
  await validarProveedor(entrada.proveedorId);
  await validarPiezas(producto.id, almacen.id, entrada.cantidad);
  const contexto = contextoDatos();
  const folio = siguienteFolio(
    PREFIJO_FOLIO_DANO,
    (await repoDanos.listarTodas()).map((d) => d.folio),
    anioDe(contexto.hoy),
  );
  return repoDanos.crear({
    folio,
    sucursalId: almacen.sucursalId,
    productoId: producto.id,
    almacenId: almacen.id,
    cantidad: entrada.cantidad,
    tipoDano: entrada.tipoDano,
    descripcion,
    fecha: contexto.hoy,
    ...(entrada.proveedorId ? { proveedorId: entrada.proveedorId } : {}),
    costoUnitario: producto.costo,
    disposicion: "PENDIENTE_DE_EVALUAR",
    estatus: "POR_REALIZAR",
    registradoPor: contexto.usuarioId,
    adjuntos: [],
  });
}

/** Lo que se evalúa o edita de un daño abierto. */
export interface EdicionDano extends CambiosDeDano {
  descripcion: string;
}

/** Evalúa o edita un daño abierto: disposición, proveedor, costo de reparación, piezas y descripción. */
export async function editarDano(
  id: string,
  edicion: EdicionDano,
): Promise<DanoDeMercancia> {
  const dano = await danoDe(id);
  const error = errorDeCambios(dano, edicion);
  if (error) throw new ErrorDeNegocio(error);
  const descripcion = edicion.descripcion.trim();
  if (!descripcion) throw new ErrorDeNegocio("Describe el daño.");
  await validarProveedor(edicion.proveedorId);
  if (edicion.cantidad !== dano.cantidad) {
    await validarPiezas(dano.productoId, dano.almacenId, edicion.cantidad);
  }
  const editado = await repoDanos.actualizar(id, {
    disposicion: edicion.disposicion,
    proveedorId: edicion.proveedorId,
    costoReparacion: edicion.costoReparacion,
    cantidad: edicion.cantidad,
    descripcion,
  });
  if (edicion.disposicion !== dano.disposicion) {
    await registrarEstado(
      editado,
      `evaluado como ${ETIQUETA_DISPOSICION_DANO[edicion.disposicion].toLowerCase()}`,
    );
  }
  return editado;
}

/* ------------------------------------------------------------------ estatus */

/** Valida y guarda el cambio de estatus, sin bitácora (la escribe quien llama). */
async function cambiarEstatus(
  dano: DanoDeMercancia,
  destino: EstatusDano,
  motivo?: string,
): Promise<DanoDeMercancia> {
  const error = errorDeTransicion(dano, destino, motivo);
  if (error) throw new ErrorDeNegocio(error);
  return repoDanos.actualizar(
    dano.id,
    aplicarTransicion(dano, destino, contextoDatos().ahora, motivo),
  );
}

function descripcionDeCambio(desde: EstatusDano, hacia: EstatusDano): string {
  return `${ETIQUETA_ESTATUS_DANO[desde]} → ${ETIQUETA_ESTATUS_DANO[hacia]}`;
}

async function transicionar(
  dano: DanoDeMercancia,
  destino: EstatusDano,
  motivo?: string,
): Promise<DanoDeMercancia> {
  const actualizado = await cambiarEstatus(dano, destino, motivo);
  await registrarEstado(actualizado, descripcionDeCambio(dano.estatus, destino));
  return actualizado;
}

/** Inicia un daño evaluado: pasa a realizando. */
export async function iniciarDano(id: string): Promise<DanoDeMercancia> {
  return transicionar(await danoDe(id), "REALIZANDO");
}

/**
 * Finaliza un daño que se está realizando. Si la pieza sale del almacén
 * (devolución o liquidación) registra el ajuste de baja; si el ajuste falla,
 * por ejemplo por falta de existencia, el daño vuelve a realizando (decisión 4).
 */
export async function finalizarDano(id: string): Promise<DanoDeMercancia> {
  const dano = await danoDe(id);
  const finalizado = await cambiarEstatus(dano, "FINALIZADA");
  if (bajaAlFinalizar(dano)) {
    try {
      await registrarAjuste({
        productoId: dano.productoId,
        almacenId: dano.almacenId,
        sentido: "DISMINUCION",
        cantidad: dano.cantidad,
        motivo: motivoDeBaja(dano),
        referencia: dano.folio,
      });
    } catch (error) {
      await repoDanos.actualizar(dano.id, {
        estatus: dano.estatus,
        cerradoEn: undefined,
      });
      throw error;
    }
  }
  await registrarEstado(
    finalizado,
    bajaAlFinalizar(dano)
      ? `${descripcionDeCambio(dano.estatus, "FINALIZADA")}, con baja de ${formatNumero(dano.cantidad)} piezas del inventario`
      : descripcionDeCambio(dano.estatus, "FINALIZADA"),
  );
  return finalizado;
}

/** Cancela un daño abierto con su motivo; no se cancela uno con el cargo ya descontado. */
export async function cancelarDano(id: string, motivo: string): Promise<DanoDeMercancia> {
  return transicionar(await danoDe(id), "CANCELADA", motivo);
}

/* ------------------------------------------------------------------ cargo, evidencia y aviso */

/** Registra que el cargo pendiente ya se descontó al proveedor; el estatus físico no cambia. */
export async function descontarCargo(id: string): Promise<DanoDeMercancia> {
  const dano = await danoDe(id);
  const error = errorDeDescuento(dano);
  if (error) throw new ErrorDeNegocio(error);
  const descontado = await repoDanos.actualizar(id, {
    cargoDescontadoEn: contextoDatos().hoy,
  });
  await registrarEstado(descontado, "cargo descontado al proveedor");
  return descontado;
}

async function danoParaEvidencia(id: string): Promise<DanoDeMercancia> {
  const dano = await danoDe(id);
  if (!danoAbierto(dano)) {
    throw new ErrorDeNegocio("Las fotos se suben mientras el daño sigue abierto.");
  }
  return dano;
}

export async function agregarEvidenciaDano(
  id: string,
  adjunto: ArchivoAdjunto,
): Promise<DanoDeMercancia> {
  const dano = await danoParaEvidencia(id);
  return repoDanos.actualizar(id, { adjuntos: [...dano.adjuntos, adjunto] });
}

export async function quitarEvidenciaDano(
  id: string,
  adjuntoId: string,
): Promise<DanoDeMercancia> {
  const dano = await danoParaEvidencia(id);
  return repoDanos.actualizar(id, {
    adjuntos: dano.adjuntos.filter((a) => a.id !== adjuntoId),
  });
}

/**
 * Avisa al proveedor por correo (simulado; decisión 8). Sin proveedor o sin
 * correo el mensaje queda `FALLIDO` por la regla del núcleo, y la pantalla lo dice.
 */
export async function avisarAlProveedor(id: string): Promise<MensajeEnviado> {
  const dano = await danoDe(id);
  const [proveedor, producto] = await Promise.all([
    dano.proveedorId ? repoProveedores.obtener(dano.proveedorId) : undefined,
    repoProductos.obtener(dano.productoId),
  ]);
  const mensaje = await enviarMensaje({
    canal: "CORREO",
    destinatario: {
      nombre: proveedor?.contacto ?? proveedor?.nombre ?? "Proveedor sin asignar",
      ...(proveedor?.correo ? { contacto: proveedor.correo } : {}),
    },
    asunto: `Mercancía dañada ${dano.folio}`,
    cuerpo:
      `Registramos ${formatNumero(dano.cantidad)} piezas de ${producto?.descripcion ?? dano.productoId} ` +
      `con daño (${ETIQUETA_TIPO_DANO[dano.tipoDano].toLowerCase()}): ${dano.descripcion}. ` +
      `Disposición: ${ETIQUETA_DISPOSICION_DANO[dano.disposicion].toLowerCase()}.`,
    origen: {
      modulo: "inventario",
      id: dano.id,
      etiqueta: `Mercancía dañada ${dano.folio}`,
    },
    automatico: false,
    sucursalId: dano.sucursalId,
  });
  await registrarEstado(
    dano,
    mensaje.estado === "ENVIADO"
      ? "aviso enviado al proveedor"
      : `el aviso al proveedor falló (${mensaje.motivoFalla ?? "sin motivo"})`,
  );
  return mensaje;
}
