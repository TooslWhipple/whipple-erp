import { repoProductos, repoProveedores, type Unidad } from "@/modulos/catalogos";
import {
  cancelarCuenta,
  crearCuentaPorPagar,
  repoCuentasPorPagar,
  type CuentaPorPagar,
} from "@/modulos/finanzas";
import {
  redondearCantidad,
  registrarEntrada,
  repoAlmacenes,
  repoMovimientosInventario,
  type MovimientoInventario,
} from "@/modulos/inventario";
import { repoProyectos } from "@/modulos/proyectos";
import { registrarEvento } from "@/nucleo/auditoria/bitacora";
import { contextoDatos } from "@/nucleo/datos/contexto";
import { siguienteFolio } from "@/nucleo/folios";
import { ErrorDeNegocio, type FechaISO } from "@/nucleo/tipos";

import {
  estadoDeOrden,
  ivaDeSubtotal,
  totalesDeOrden,
  transicionRequisicion,
  validarRecepcion,
} from "../dominio/compras";
import type {
  AccionRequisicion,
  LineaRecepcion,
  OrdenCompra,
  PartidaOrden,
  PartidaRequisicion,
  Recepcion,
  Requisicion,
} from "../dominio/tipos";
import { repoOrdenesCompra, repoRecepciones, repoRequisiciones } from "./repositorios";

const MENSAJE_SIN_SUCURSAL = "Selecciona una sucursal para operar.";
const PREFIJO_REQUISICION = "REQ";
const PREFIJO_ORDEN = "OC";

/* ------------------------------------------------------------------ apoyo */

/** Decisión 16: las escrituras de varios pasos exigen sucursal activa antes de escribir. */
function sucursalActiva(): string {
  const { sucursalActivaId } = contextoDatos();
  if (sucursalActivaId === null) {
    throw new ErrorDeNegocio(MENSAJE_SIN_SUCURSAL);
  }
  return sucursalActivaId;
}

/** Quita las llaves con `undefined`, para no guardar campos vacíos. */
function sinIndefinidos<T extends object>(objeto: T): T {
  return Object.fromEntries(
    Object.entries(objeto).filter(([, valor]) => valor !== undefined),
  ) as T;
}

function textoOpcional(texto: string | undefined): string | undefined {
  const limpio = texto?.trim();
  return limpio ? limpio : undefined;
}

function anioDeHoy(): number {
  return Number(contextoDatos().hoy.slice(0, 4));
}

/** Partida con descripción y unidad: las de producto las toman del catálogo. */
interface PartidaCapturada {
  productoId?: string;
  descripcion: string;
  unidad: Unidad;
  cantidad: number;
}

async function normalizarPartidas<T extends PartidaCapturada>(
  partidas: readonly T[],
): Promise<T[]> {
  if (partidas.length === 0) {
    throw new ErrorDeNegocio("Agrega al menos una partida.");
  }
  const productos = new Map((await repoProductos.listarTodas()).map((p) => [p.id, p]));
  return partidas.map((partida) => {
    if (!Number.isFinite(partida.cantidad) || partida.cantidad <= 0) {
      throw new ErrorDeNegocio("La cantidad de cada partida debe ser mayor que cero.");
    }
    if (partida.productoId !== undefined) {
      const producto = productos.get(partida.productoId);
      if (!producto) {
        throw new ErrorDeNegocio(
          "Una partida trae un producto que no está en el catálogo.",
        );
      }
      return {
        ...partida,
        descripcion: producto.descripcion,
        unidad: producto.unidad,
        cantidad: redondearCantidad(partida.cantidad),
      };
    }
    const descripcion = partida.descripcion.trim();
    if (!descripcion) {
      throw new ErrorDeNegocio(
        "Elige un producto o describe lo que se pide en cada partida.",
      );
    }
    return { ...partida, descripcion, cantidad: redondearCantidad(partida.cantidad) };
  });
}

async function validarProyecto(proyectoId: string | undefined): Promise<void> {
  if (proyectoId !== undefined && !(await repoProyectos.obtener(proyectoId))) {
    throw new ErrorDeNegocio(
      "No se encontró el proyecto. Puede que sea de otra sucursal.",
    );
  }
}

/* ------------------------------------------------------------------ requisiciones */

export interface DatosRequisicion {
  proyectoId?: string;
  fechaRequerida: FechaISO;
  partidas: PartidaRequisicion[];
  notas?: string;
}

async function prepararRequisicion(
  datos: DatosRequisicion,
  fecha: FechaISO,
): Promise<Omit<DatosRequisicion, "partidas"> & { partidas: PartidaRequisicion[] }> {
  if (datos.fechaRequerida < fecha) {
    throw new ErrorDeNegocio(
      "La fecha requerida no puede ser anterior a la de la requisición.",
    );
  }
  await validarProyecto(datos.proyectoId);
  return {
    proyectoId: datos.proyectoId,
    fechaRequerida: datos.fechaRequerida,
    partidas: await normalizarPartidas(datos.partidas),
    notas: textoOpcional(datos.notas),
  };
}

async function obtenerRequisicion(id: string): Promise<Requisicion> {
  const requisicion = await repoRequisiciones.obtener(id);
  if (!requisicion) {
    throw new ErrorDeNegocio(
      "No se encontró la requisición. Puede que sea de otra sucursal.",
    );
  }
  return requisicion;
}

/** Nueva requisición en borrador, a nombre de quien la captura, con folio `REQ-AAAA-NNNN`. */
export async function crearRequisicion(datos: DatosRequisicion): Promise<Requisicion> {
  sucursalActiva();
  const contexto = contextoDatos();
  const preparada = await prepararRequisicion(datos, contexto.hoy);
  const folio = siguienteFolio(
    PREFIJO_REQUISICION,
    (await repoRequisiciones.listarTodas()).map((r) => r.folio),
    anioDeHoy(),
  );
  return repoRequisiciones.crear(
    sinIndefinidos({
      ...preparada,
      folio,
      solicitanteId: contexto.usuarioId,
      fecha: contexto.hoy,
      estado: "BORRADOR" as const,
      transiciones: [],
    }),
  );
}

/** Edición de una requisición; solo mientras es borrador. */
export async function editarRequisicion(
  id: string,
  cambios: DatosRequisicion,
): Promise<Requisicion> {
  const requisicion = await obtenerRequisicion(id);
  if (requisicion.estado !== "BORRADOR") {
    throw new ErrorDeNegocio("Solo se edita una requisición en borrador.");
  }
  const preparada = await prepararRequisicion(cambios, requisicion.fecha);
  return repoRequisiciones.actualizar(id, preparada);
}

async function aplicarTransicion(
  id: string,
  accion: AccionRequisicion,
  extra: Partial<Pick<Requisicion, "motivoRechazo" | "ordenId">> = {},
): Promise<Requisicion> {
  const requisicion = await obtenerRequisicion(id);
  const estado = transicionRequisicion(requisicion.estado, accion);
  const contexto = contextoDatos();
  const actualizada = await repoRequisiciones.actualizar(id, {
    ...extra,
    estado,
    transiciones: [
      ...requisicion.transiciones,
      { accion, estado, momento: contexto.ahora, usuarioId: contexto.usuarioId },
    ],
  });
  await registrarEvento({
    accion: "ESTADO",
    coleccion: repoRequisiciones.coleccion,
    etiqueta: "Requisiciones",
    entidadId: id,
    descripcion: `Requisición ${requisicion.folio}: ${estado.toLowerCase()}`,
  });
  return actualizada;
}

export function solicitarRequisicion(id: string): Promise<Requisicion> {
  return aplicarTransicion(id, "SOLICITAR");
}

export function aprobarRequisicion(id: string): Promise<Requisicion> {
  return aplicarTransicion(id, "APROBAR");
}

export async function rechazarRequisicion(
  id: string,
  motivo: string,
): Promise<Requisicion> {
  const motivoRechazo = textoOpcional(motivo);
  if (!motivoRechazo) {
    throw new ErrorDeNegocio("Escribe el motivo del rechazo.");
  }
  return aplicarTransicion(id, "RECHAZAR", { motivoRechazo });
}

/* ------------------------------------------------------------------ órdenes */

export interface PartidaNuevaOrden extends PartidaCapturada {
  costoUnitario: number;
}

export interface DatosOrden {
  proveedorId: string;
  almacenId: string;
  proyectoId?: string;
  requisicionId?: string;
  fechaEntrega?: FechaISO;
  partidas: PartidaNuevaOrden[];
  notas?: string;
}

async function obtenerOrden(id: string): Promise<OrdenCompra> {
  const orden = await repoOrdenesCompra.obtener(id);
  if (!orden) {
    throw new ErrorDeNegocio(
      "No se encontró la orden de compra. Puede que sea de otra sucursal.",
    );
  }
  return orden;
}

/** Valida y arma la orden sin escribirla (la usan `crearOrden` y `generarOrden`). */
async function prepararOrden(
  datos: DatosOrden,
): Promise<Omit<OrdenCompra, "id" | "creadoEn" | "actualizadoEn">> {
  const sucursalId = sucursalActiva();
  const contexto = contextoDatos();
  const proveedor = await repoProveedores.obtener(datos.proveedorId);
  if (!proveedor) {
    throw new ErrorDeNegocio("No se encontró el proveedor.");
  }
  if (!proveedor.activo) {
    throw new ErrorDeNegocio(`${proveedor.nombre} está inactivo: elige otro proveedor.`);
  }
  const almacen = await repoAlmacenes.obtener(datos.almacenId);
  if (!almacen || almacen.sucursalId !== sucursalId) {
    throw new ErrorDeNegocio("Elige un almacén de entrega de esta sucursal.");
  }
  if (!almacen.activo) {
    throw new ErrorDeNegocio(`El almacén ${almacen.clave} está inactivo: elige otro.`);
  }
  await validarProyecto(datos.proyectoId);
  if (datos.fechaEntrega !== undefined && datos.fechaEntrega < contexto.hoy) {
    throw new ErrorDeNegocio("La fecha de entrega no puede ser anterior a hoy.");
  }
  const normalizadas = await normalizarPartidas(datos.partidas);
  const partidas = normalizadas.map((partida, i): PartidaOrden => {
    if (!Number.isFinite(partida.costoUnitario) || partida.costoUnitario < 0) {
      throw new ErrorDeNegocio("El costo unitario no puede ser negativo.");
    }
    return sinIndefinidos({
      id: `p${i + 1}`,
      productoId: partida.productoId,
      descripcion: partida.descripcion,
      unidad: partida.unidad,
      cantidad: partida.cantidad,
      costoUnitario: partida.costoUnitario,
      cantidadRecibida: 0,
    });
  });
  const { subtotal } = totalesDeOrden({ partidas, iva: 0 });
  if (subtotal <= 0) {
    throw new ErrorDeNegocio("El importe de la orden debe ser mayor que cero.");
  }
  const folio = siguienteFolio(
    PREFIJO_ORDEN,
    (await repoOrdenesCompra.listarTodas()).map((o) => o.folio),
    anioDeHoy(),
  );
  return sinIndefinidos({
    folio,
    proveedorId: proveedor.id,
    almacenId: almacen.id,
    proyectoId: datos.proyectoId,
    requisicionId: datos.requisicionId,
    fecha: contexto.hoy,
    fechaEntrega: datos.fechaEntrega,
    partidas,
    iva: ivaDeSubtotal(subtotal),
    cancelada: false,
    emitidaPor: contexto.usuarioId,
    notas: textoOpcional(datos.notas),
    sucursalId: almacen.sucursalId,
  });
}

/** Orden directa a un proveedor, con folio `OC-AAAA-NNNN` y el IVA de `TASA_IVA`. */
export async function crearOrden(datos: DatosOrden): Promise<OrdenCompra> {
  return repoOrdenesCompra.crear(await prepararOrden(datos));
}

export interface DatosGenerarOrden {
  proveedorId: string;
  almacenId: string;
  fechaEntrega?: FechaISO;
  /** Costo unitario de cada partida de la requisición, en el mismo orden. */
  costos: number[];
  notas?: string;
}

/**
 * Orden desde una requisición aprobada: copia sus partidas y su proyecto, y
 * deja la requisición como ordenada. Si eso falla, borra la orden.
 */
export async function generarOrden(
  requisicionId: string,
  datos: DatosGenerarOrden,
): Promise<OrdenCompra> {
  sucursalActiva();
  const requisicion = await obtenerRequisicion(requisicionId);
  transicionRequisicion(requisicion.estado, "ORDENAR");
  if (datos.costos.length !== requisicion.partidas.length) {
    throw new ErrorDeNegocio("Captura el costo de cada partida.");
  }
  const preparada = await prepararOrden({
    proveedorId: datos.proveedorId,
    almacenId: datos.almacenId,
    proyectoId: requisicion.proyectoId,
    requisicionId: requisicion.id,
    fechaEntrega: datos.fechaEntrega,
    notas: datos.notas,
    partidas: requisicion.partidas.map((partida, i) => ({
      ...partida,
      costoUnitario: datos.costos[i],
    })),
  });
  const orden = await repoOrdenesCompra.crear(preparada);
  try {
    await aplicarTransicion(requisicion.id, "ORDENAR", { ordenId: orden.id });
  } catch (error) {
    await repoOrdenesCompra.eliminar(orden.id);
    throw error;
  }
  return orden;
}

export interface EntradaRecepcion {
  lineas: LineaRecepcion[];
  notas?: string;
}

/**
 * Recibe una orden total o parcialmente (decisiones 14 y 16). Valida todo
 * antes de escribir; luego crea la recepción, una entrada de inventario por
 * cada partida de producto inventariable (al costo de la orden) y actualiza lo
 * recibido. Si una escritura falla, borra lo creado.
 */
export async function recibirOrden(
  ordenId: string,
  entrada: EntradaRecepcion,
): Promise<{
  orden: OrdenCompra;
  recepcion: Recepcion;
  movimientos: MovimientoInventario[];
}> {
  const sucursalId = sucursalActiva();
  const orden = await obtenerOrden(ordenId);
  if (orden.cancelada) {
    throw new ErrorDeNegocio("La orden está cancelada: no se recibe.");
  }
  const almacen = await repoAlmacenes.obtener(orden.almacenId);
  if (!almacen) {
    throw new ErrorDeNegocio("No se encontró el almacén de la orden.");
  }
  if (!almacen.activo) {
    throw new ErrorDeNegocio(
      `El almacén ${almacen.clave} está inactivo: reactívalo para recibir la orden.`,
    );
  }
  const lineas = validarRecepcion(orden, entrada.lineas);
  const productos = new Map((await repoProductos.listarTodas()).map((p) => [p.id, p]));
  const contexto = contextoDatos();

  const recepcion = await repoRecepciones.crear(
    sinIndefinidos({
      ordenId: orden.id,
      almacenId: almacen.id,
      fecha: contexto.hoy,
      lineas,
      recibidoPor: contexto.usuarioId,
      notas: textoOpcional(entrada.notas),
      sucursalId,
    }),
  );
  const movimientos: MovimientoInventario[] = [];
  try {
    for (const linea of lineas) {
      const partida = orden.partidas.find((p) => p.id === linea.partidaId);
      const producto = partida?.productoId
        ? productos.get(partida.productoId)
        : undefined;
      if (!partida || !producto?.inventariable) {
        continue;
      }
      movimientos.push(
        await registrarEntrada({
          productoId: producto.id,
          almacenId: almacen.id,
          cantidad: linea.cantidad,
          costoUnitario: partida.costoUnitario,
          origen: "ORDEN_COMPRA",
          origenId: orden.id,
          referencia: orden.folio,
          proyectoId: orden.proyectoId,
        }),
      );
    }
    const recibido = new Map(lineas.map((l) => [l.partidaId, l.cantidad]));
    const actualizada = await repoOrdenesCompra.actualizar(orden.id, {
      partidas: orden.partidas.map((partida) => ({
        ...partida,
        cantidadRecibida: redondearCantidad(
          partida.cantidadRecibida + (recibido.get(partida.id) ?? 0),
        ),
      })),
    });
    return { orden: actualizada, recepcion, movimientos };
  } catch (error) {
    for (const movimiento of movimientos) {
      await repoMovimientosInventario.eliminar(movimiento.id);
    }
    await repoRecepciones.eliminar(recepcion.id);
    throw error;
  }
}

export interface FacturaProveedor {
  folio: string;
  fecha: FechaISO;
}

/**
 * Registra la factura del proveedor de una orden recibida por completo
 * (decisiones 6 y 16): crea la cuenta por pagar por el total de la orden y la
 * liga a la orden. Si ligarla falla, borra la cuenta.
 */
export async function registrarFacturaDeOrden(
  ordenId: string,
  factura: FacturaProveedor,
): Promise<{ orden: OrdenCompra; cuenta: CuentaPorPagar }> {
  sucursalActiva();
  const orden = await obtenerOrden(ordenId);
  if (orden.cancelada) {
    throw new ErrorDeNegocio("La orden está cancelada: no se factura.");
  }
  if (orden.cuentaPorPagarId) {
    throw new ErrorDeNegocio("La orden ya tiene registrada la factura del proveedor.");
  }
  if (estadoDeOrden(orden) !== "RECIBIDA") {
    throw new ErrorDeNegocio(
      "Solo se registra la factura de una orden recibida por completo.",
    );
  }
  const folio = factura.folio.trim();
  if (!folio) {
    throw new ErrorDeNegocio("Escribe el folio de la factura del proveedor.");
  }
  if (factura.fecha > contextoDatos().hoy) {
    throw new ErrorDeNegocio("La fecha de la factura no puede ser futura.");
  }
  const { subtotal, iva } = totalesDeOrden(orden);
  const cuenta = await crearCuentaPorPagar({
    folio,
    descripcion: `Orden de compra ${orden.folio}`,
    fechaEmision: factura.fecha,
    subtotal,
    iva,
    moneda: "MXN",
    origen: "ORDEN_COMPRA",
    origenId: orden.id,
    proyectoId: orden.proyectoId,
    proveedorId: orden.proveedorId,
    clasificacion: "MATERIALES",
  });
  try {
    const actualizada = await repoOrdenesCompra.actualizar(orden.id, {
      cuentaPorPagarId: cuenta.id,
    });
    return { orden: actualizada, cuenta };
  } catch (error) {
    await repoCuentasPorPagar.eliminar(cuenta.id);
    throw error;
  }
}

/**
 * Anula la factura del proveedor de una orden (decisión 17): cancela su cuenta
 * por pagar (se rechaza si tiene pagos) y la orden vuelve a recibida sin factura.
 */
export async function anularFacturaDeOrden(ordenId: string): Promise<OrdenCompra> {
  sucursalActiva();
  const orden = await obtenerOrden(ordenId);
  if (!orden.cuentaPorPagarId) {
    throw new ErrorDeNegocio("La orden no tiene factura registrada.");
  }
  const cuenta = (await repoCuentasPorPagar.listarTodas()).find(
    (c) => c.id === orden.cuentaPorPagarId,
  );
  if (cuenta && !cuenta.cancelada) {
    await cancelarCuenta("PAGAR", cuenta.id);
  }
  const actualizada = await repoOrdenesCompra.actualizar(orden.id, {
    cuentaPorPagarId: undefined,
  });
  await registrarEvento({
    accion: "ESTADO",
    coleccion: repoOrdenesCompra.coleccion,
    etiqueta: "Órdenes de compra",
    entidadId: orden.id,
    descripcion: `Factura del proveedor anulada en la orden ${orden.folio}`,
  });
  return actualizada;
}

/** Cancela una orden sin recepciones (decisión 5). */
export async function cancelarOrden(ordenId: string): Promise<OrdenCompra> {
  const orden = await obtenerOrden(ordenId);
  if (orden.cancelada) {
    throw new ErrorDeNegocio("La orden ya está cancelada.");
  }
  const conRecepciones =
    orden.partidas.some((p) => p.cantidadRecibida > 0) ||
    (await repoRecepciones.listarTodas()).some((r) => r.ordenId === orden.id);
  if (conRecepciones) {
    throw new ErrorDeNegocio("La orden ya tiene recepciones: no se cancela.");
  }
  const actualizada = await repoOrdenesCompra.actualizar(orden.id, { cancelada: true });
  await registrarEvento({
    accion: "ESTADO",
    coleccion: repoOrdenesCompra.coleccion,
    etiqueta: "Órdenes de compra",
    entidadId: orden.id,
    descripcion: `Orden ${orden.folio} cancelada`,
  });
  return actualizada;
}
