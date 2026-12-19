import { repoProductos, type Producto } from "@/modulos/catalogos";
import { repoProyectos } from "@/modulos/proyectos";
import { contextoDatos } from "@/nucleo/datos/contexto";
import { siguienteFolio } from "@/nucleo/folios";
import { ErrorDeNegocio } from "@/nucleo/tipos";

import {
  existenciaDe,
  existencias,
  redondearCantidad,
  validarSalida,
} from "../dominio/existencias";
import type {
  Almacen,
  MovimientoInventario,
  OrigenMovimiento,
  SentidoAjuste,
} from "../dominio/tipos";
import { repoAlmacenes, repoMovimientosInventario } from "./repositorios";

const MENSAJE_SIN_SUCURSAL = "Selecciona una sucursal para operar.";

/* ------------------------------------------------------------------ apoyo */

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

async function obtenerAlmacen(id: string): Promise<Almacen> {
  const almacen = await repoAlmacenes.obtener(id);
  if (!almacen) {
    throw new ErrorDeNegocio(
      "No se encontró el almacén. Puede que sea de otra sucursal.",
    );
  }
  return almacen;
}

function exigirSucursalActiva(): void {
  if (contextoDatos().sucursalActivaId === null) {
    throw new ErrorDeNegocio(MENSAJE_SIN_SUCURSAL);
  }
}

function exigirActivo(almacen: Almacen): void {
  if (!almacen.activo) {
    throw new ErrorDeNegocio(
      `El almacén ${almacen.clave} está inactivo: no recibe movimientos.`,
    );
  }
}

async function obtenerInventariable(id: string): Promise<Producto> {
  const producto = await repoProductos.obtener(id);
  if (!producto) {
    throw new ErrorDeNegocio("No se encontró el producto.");
  }
  if (!producto.inventariable) {
    throw new ErrorDeNegocio(
      `${producto.descripcion} no es inventariable: no lleva existencias.`,
    );
  }
  return producto;
}

function validarCantidad(cantidad: number): number {
  if (!Number.isFinite(cantidad) || cantidad <= 0) {
    throw new ErrorDeNegocio("La cantidad debe ser mayor que cero.");
  }
  return redondearCantidad(cantidad);
}

/** Movimientos del almacén, sin filtro de sucursal (el almacén ya se validó). */
async function movimientosDe(almacenId: string): Promise<MovimientoInventario[]> {
  return (await repoMovimientosInventario.listarTodas()).filter(
    (m) => m.almacenId === almacenId,
  );
}

/** Referencia propia o el siguiente folio de la serie (`SAL-AAAA-NNNN`, `AJU-…`, `TRA-…`). */
async function referenciaO(prefijo: string, propia: string | undefined): Promise<string> {
  const limpia = textoOpcional(propia);
  if (limpia) {
    return limpia;
  }
  const referencias = (await repoMovimientosInventario.listarTodas()).map(
    (m) => m.referencia,
  );
  return siguienteFolio(prefijo, referencias, Number(contextoDatos().hoy.slice(0, 4)));
}

/** Datos del movimiento que pone el servicio: fecha de hoy, quien registra y la sucursal del almacén. */
function crearMovimiento(
  almacen: Almacen,
  datos: Omit<
    MovimientoInventario,
    | "id"
    | "creadoEn"
    | "actualizadoEn"
    | "sucursalId"
    | "almacenId"
    | "fecha"
    | "registradoPor"
  >,
): Promise<MovimientoInventario> {
  const contexto = contextoDatos();
  return repoMovimientosInventario.crear(
    sinIndefinidos({
      ...datos,
      almacenId: almacen.id,
      sucursalId: almacen.sucursalId,
      fecha: contexto.hoy,
      registradoPor: contexto.usuarioId,
    }),
  );
}

/* ------------------------------------------------------------------ movimientos */

export interface EntradaInventario {
  productoId: string;
  almacenId: string;
  cantidad: number;
  costoUnitario: number;
  /** Las entradas por ajuste o traspaso las crean sus propios servicios. */
  origen: Extract<OrigenMovimiento, "MANUAL" | "ORDEN_COMPRA">;
  origenId?: string;
  referencia: string;
  proyectoId?: string;
}

function exigirReferencia(referencia: string, mensaje: string): string {
  const limpia = textoOpcional(referencia);
  if (!limpia) {
    throw new ErrorDeNegocio(mensaje);
  }
  return limpia;
}

/** Almacén activo, producto inventariable, cantidad y costo de una entrada ya validados. */
async function validarEntradaDeAlmacen(
  almacenId: string,
  productoId: string,
  cantidadRecibida: number,
  costoUnitario: number,
): Promise<{ almacen: Almacen; cantidad: number }> {
  const almacen = await obtenerAlmacen(almacenId);
  exigirActivo(almacen);
  await obtenerInventariable(productoId);
  const cantidad = validarCantidad(cantidadRecibida);
  if (!Number.isFinite(costoUnitario) || costoUnitario < 0) {
    throw new ErrorDeNegocio("El costo unitario no puede ser negativo.");
  }
  return { almacen, cantidad };
}

/** Entrada de mercancía al costo dado, con la fecha de hoy y la sucursal del almacén. */
export async function registrarEntrada(
  entrada: EntradaInventario,
): Promise<MovimientoInventario> {
  const { almacen, cantidad } = await validarEntradaDeAlmacen(
    entrada.almacenId,
    entrada.productoId,
    entrada.cantidad,
    entrada.costoUnitario,
  );
  const referencia = exigirReferencia(
    entrada.referencia,
    "Escribe la referencia de la entrada.",
  );
  return crearMovimiento(almacen, {
    tipo: "ENTRADA",
    origen: entrada.origen,
    origenId: entrada.origenId,
    productoId: entrada.productoId,
    cantidad,
    costoUnitario: entrada.costoUnitario,
    referencia,
    proyectoId: entrada.proyectoId,
  });
}

export interface SalidaInventario {
  productoId: string;
  almacenId: string;
  cantidad: number;
  /** Con proyecto es consumo de material en obra (decisión 4). */
  proyectoId?: string;
  referencia?: string;
  motivo?: string;
}

/** Almacén, cantidad y existencia de una salida ya validada: no se saca más de lo que hay. */
async function validarSalidaDeAlmacen(
  almacenId: string,
  productoId: string,
  cantidadPedida: number,
): Promise<{ almacen: Almacen; cantidad: number; costoUnitario: number }> {
  const almacen = await obtenerAlmacen(almacenId);
  await obtenerInventariable(productoId);
  const cantidad = validarCantidad(cantidadPedida);
  const existencia = validarSalida(
    await movimientosDe(almacen.id),
    productoId,
    almacen.id,
    cantidad,
  );
  return { almacen, cantidad, costoUnitario: existencia.costoPromedio };
}

/** Salida al costo promedio vigente; no se saca más de lo que hay. */
export async function registrarSalida(
  salida: SalidaInventario,
): Promise<MovimientoInventario> {
  if (
    salida.proyectoId !== undefined &&
    !(await repoProyectos.obtener(salida.proyectoId))
  ) {
    throw new ErrorDeNegocio(
      "No se encontró el proyecto. Puede que sea de otra sucursal.",
    );
  }
  const { almacen, cantidad, costoUnitario } = await validarSalidaDeAlmacen(
    salida.almacenId,
    salida.productoId,
    salida.cantidad,
  );
  return crearMovimiento(almacen, {
    tipo: "SALIDA",
    origen: "MANUAL",
    productoId: salida.productoId,
    cantidad,
    costoUnitario,
    referencia: await referenciaO("SAL", salida.referencia),
    motivo: textoOpcional(salida.motivo),
    proyectoId: salida.proyectoId,
  });
}

/** Mercancía que sale del almacén de mostrador al facturar una venta (decisión 3 del sub-plan 14). */
export interface SalidaDeVenta {
  productoId: string;
  almacenId: string;
  cantidad: number;
  /** Va en `MovimientoInventario.origenId`. */
  facturaId: string;
  referencia: string;
}

/**
 * Salida por venta al costo promedio vigente: origen `VENTA` y el id de la
 * factura en `origenId`. Valida como `registrarSalida`, sin proyecto.
 */
export async function registrarSalidaDeVenta(
  salida: SalidaDeVenta,
): Promise<MovimientoInventario> {
  const referencia = exigirReferencia(
    salida.referencia,
    "Escribe la referencia de la venta.",
  );
  const { almacen, cantidad, costoUnitario } = await validarSalidaDeAlmacen(
    salida.almacenId,
    salida.productoId,
    salida.cantidad,
  );
  return crearMovimiento(almacen, {
    tipo: "SALIDA",
    origen: "VENTA",
    origenId: salida.facturaId,
    productoId: salida.productoId,
    cantidad,
    costoUnitario,
    referencia,
  });
}

export interface AjusteInventario {
  productoId: string;
  almacenId: string;
  sentido: SentidoAjuste;
  /** Siempre positiva: el sentido dice si suma o resta. */
  cantidad: number;
  motivo: string;
  referencia?: string;
}

/**
 * Ajuste con motivo obligatorio (decisión 3). La disminución se valida contra
 * lo disponible y sale al promedio vigente; el aumento entra al promedio
 * vigente o, con la existencia en cero, al costo del producto.
 */
export async function registrarAjuste(
  ajuste: AjusteInventario,
): Promise<MovimientoInventario> {
  const motivo = textoOpcional(ajuste.motivo);
  if (!motivo) {
    throw new ErrorDeNegocio("Escribe el motivo del ajuste.");
  }
  const almacen = await obtenerAlmacen(ajuste.almacenId);
  const producto = await obtenerInventariable(ajuste.productoId);
  const cantidad = validarCantidad(ajuste.cantidad);
  const movimientos = await movimientosDe(almacen.id);
  let costoUnitario: number;
  if (ajuste.sentido === "AUMENTO") {
    exigirActivo(almacen);
    const existencia = existenciaDe(movimientos, producto.id, almacen.id);
    costoUnitario = existencia.cantidad > 0 ? existencia.costoPromedio : producto.costo;
  } else {
    costoUnitario = validarSalida(
      movimientos,
      producto.id,
      almacen.id,
      cantidad,
    ).costoPromedio;
  }
  return crearMovimiento(almacen, {
    tipo: ajuste.sentido === "AUMENTO" ? "ENTRADA" : "SALIDA",
    origen: "AJUSTE",
    productoId: producto.id,
    cantidad,
    costoUnitario,
    referencia: await referenciaO("AJU", ajuste.referencia),
    motivo,
  });
}

export interface TraspasoInventario {
  productoId: string;
  almacenOrigenId: string;
  almacenDestinoId: string;
  cantidad: number;
  referencia?: string;
}

/**
 * Traspaso entre dos almacenes de la misma sucursal (decisión 12): una salida
 * en el origen y una entrada en el destino, con la misma referencia y al costo
 * promedio del origen. Si la entrada falla, se borra la salida.
 */
export async function traspasar(
  traspaso: TraspasoInventario,
): Promise<{ salida: MovimientoInventario; entrada: MovimientoInventario }> {
  exigirSucursalActiva();
  if (traspaso.almacenOrigenId === traspaso.almacenDestinoId) {
    throw new ErrorDeNegocio("Elige un almacén de destino distinto al de origen.");
  }
  const origen = await obtenerAlmacen(traspaso.almacenOrigenId);
  // El destino se busca en toda la empresa para explicar por qué no se permite otra sucursal.
  const destino = (await repoAlmacenes.listarTodas()).find(
    (almacen) => almacen.id === traspaso.almacenDestinoId,
  );
  if (!destino) {
    throw new ErrorDeNegocio("No se encontró el almacén de destino.");
  }
  if (origen.sucursalId !== destino.sucursalId) {
    throw new ErrorDeNegocio("Solo se traspasa entre almacenes de la misma sucursal.");
  }
  exigirActivo(destino);
  await obtenerInventariable(traspaso.productoId);
  const cantidad = validarCantidad(traspaso.cantidad);
  const existencia = validarSalida(
    await movimientosDe(origen.id),
    traspaso.productoId,
    origen.id,
    cantidad,
  );
  const referencia = await referenciaO("TRA", traspaso.referencia);
  const comun = {
    origen: "TRASPASO" as const,
    productoId: traspaso.productoId,
    cantidad,
    costoUnitario: existencia.costoPromedio,
    referencia,
  };

  const salida = await crearMovimiento(origen, {
    ...comun,
    tipo: "SALIDA",
    almacenContraparteId: destino.id,
  });
  try {
    const entrada = await crearMovimiento(destino, {
      ...comun,
      tipo: "ENTRADA",
      almacenContraparteId: origen.id,
    });
    return { salida, entrada };
  } catch (error) {
    await repoMovimientosInventario.eliminar(salida.id);
    throw error;
  }
}

/** Envío de mercancía a un almacén de otra sucursal: la salida del primer tiempo del traspaso. */
export interface EnvioEntreSucursales {
  productoId: string;
  almacenOrigenId: string;
  almacenDestinoId: string;
  cantidad: number;
  referencia: string;
}

/** Recepción del envío en el destino, al costo con que salió del origen. */
export interface RecepcionEntreSucursales extends EnvioEntreSucursales {
  costoUnitario: number;
}

/** Un almacén de cualquier sucursal (para validar la otra punta de un traspaso entre sucursales). */
async function almacenDeLaEmpresa(id: string, mensaje: string): Promise<Almacen> {
  const almacen = (await repoAlmacenes.listarTodas()).find((a) => a.id === id);
  if (!almacen) {
    throw new ErrorDeNegocio(mensaje);
  }
  return almacen;
}

/**
 * Primer tiempo de un traspaso entre sucursales (decisión 16 del sub-plan 14):
 * la salida de origen `TRASPASO` del almacén de la sucursal activa, al costo
 * promedio vigente, con el destino en `almacenContraparteId`. La entrada la
 * registra quien recibe, con `registrarRecepcionEntreSucursales`.
 */
export async function registrarEnvioEntreSucursales(
  envio: EnvioEntreSucursales,
): Promise<MovimientoInventario> {
  exigirSucursalActiva();
  const referencia = exigirReferencia(
    envio.referencia,
    "Escribe la referencia del envío.",
  );
  const origen = await obtenerAlmacen(envio.almacenOrigenId);
  const destino = await almacenDeLaEmpresa(
    envio.almacenDestinoId,
    "No se encontró el almacén de destino.",
  );
  if (destino.sucursalId === origen.sucursalId) {
    throw new ErrorDeNegocio(
      "El destino es de la misma sucursal: usa Traspasos entre almacenes.",
    );
  }
  exigirActivo(destino);
  const { cantidad, costoUnitario } = await validarSalidaDeAlmacen(
    origen.id,
    envio.productoId,
    envio.cantidad,
  );
  return crearMovimiento(origen, {
    tipo: "SALIDA",
    origen: "TRASPASO",
    productoId: envio.productoId,
    cantidad,
    costoUnitario,
    referencia,
    almacenContraparteId: destino.id,
  });
}

/**
 * Segundo tiempo de un traspaso entre sucursales: la entrada de origen
 * `TRASPASO` en el almacén de la sucursal activa, al costo con que salió y con
 * la misma referencia que el envío.
 */
export async function registrarRecepcionEntreSucursales(
  recepcion: RecepcionEntreSucursales,
): Promise<MovimientoInventario> {
  exigirSucursalActiva();
  const referencia = exigirReferencia(
    recepcion.referencia,
    "Escribe la referencia del envío.",
  );
  const { almacen: destino, cantidad } = await validarEntradaDeAlmacen(
    recepcion.almacenDestinoId,
    recepcion.productoId,
    recepcion.cantidad,
    recepcion.costoUnitario,
  );
  const origen = await almacenDeLaEmpresa(
    recepcion.almacenOrigenId,
    "No se encontró el almacén de origen.",
  );
  return crearMovimiento(destino, {
    tipo: "ENTRADA",
    origen: "TRASPASO",
    productoId: recepcion.productoId,
    cantidad,
    costoUnitario: recepcion.costoUnitario,
    referencia,
    almacenContraparteId: origen.id,
  });
}

/* ------------------------------------------------------------------ almacenes */

export interface DatosAlmacen {
  clave: string;
  nombre: string;
  ubicacion: string;
  /** Con proyecto es almacén de obra y toma la sucursal del proyecto. */
  proyectoId?: string;
}

export function normalizarClaveAlmacen(clave: string): string {
  return clave.trim().toUpperCase();
}

/** Alta o edición de un almacén: clave única en toda la empresa y proyecto de la misma sucursal. */
export async function guardarAlmacen(datos: DatosAlmacen, id?: string): Promise<Almacen> {
  const clave = normalizarClaveAlmacen(datos.clave);
  const nombre = datos.nombre.trim();
  if (!clave) {
    throw new ErrorDeNegocio("Escribe la clave del almacén.");
  }
  if (!nombre) {
    throw new ErrorDeNegocio("Escribe el nombre del almacén.");
  }
  const repetida = (await repoAlmacenes.listarTodas()).some(
    (almacen) => almacen.id !== id && normalizarClaveAlmacen(almacen.clave) === clave,
  );
  if (repetida) {
    throw new ErrorDeNegocio(`Ya hay un almacén con la clave ${clave}.`);
  }
  const actual = id === undefined ? undefined : await obtenerAlmacen(id);
  let sucursalId = actual?.sucursalId;
  if (datos.proyectoId !== undefined) {
    const proyecto = await repoProyectos.obtener(datos.proyectoId);
    if (!proyecto) {
      throw new ErrorDeNegocio(
        "No se encontró el proyecto. Puede que sea de otra sucursal.",
      );
    }
    if (actual && proyecto.sucursalId !== actual.sucursalId) {
      throw new ErrorDeNegocio("El proyecto es de otra sucursal que el almacén.");
    }
    sucursalId = proyecto.sucursalId;
  }
  const limpios = {
    clave,
    nombre,
    ubicacion: datos.ubicacion.trim(),
    proyectoId: datos.proyectoId,
  };
  if (actual) {
    return repoAlmacenes.actualizar(actual.id, limpios);
  }
  return repoAlmacenes.crear(sinIndefinidos({ ...limpios, activo: true, sucursalId }));
}

/** Desactiva un almacén sin existencias (decisión 7). */
export async function desactivarAlmacen(id: string): Promise<Almacen> {
  const almacen = await obtenerAlmacen(id);
  if (!almacen.activo) {
    throw new ErrorDeNegocio("El almacén ya está inactivo.");
  }
  const conExistencia = existencias(await movimientosDe(almacen.id)).some(
    (existencia) => existencia.cantidad > 0,
  );
  if (conExistencia) {
    throw new ErrorDeNegocio(
      "El almacén tiene existencias: sácalas o traspásalas antes de desactivarlo.",
    );
  }
  return repoAlmacenes.actualizar(almacen.id, { activo: false });
}

export async function reactivarAlmacen(id: string): Promise<Almacen> {
  const almacen = await obtenerAlmacen(id);
  if (almacen.activo) {
    throw new ErrorDeNegocio("El almacén ya está activo.");
  }
  return repoAlmacenes.actualizar(almacen.id, { activo: true });
}
