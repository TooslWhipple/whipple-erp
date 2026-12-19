import { repoProveedores } from "@/modulos/catalogos";
import { registrarEvento } from "@/nucleo/auditoria/bitacora";
import { contextoDatos } from "@/nucleo/datos/contexto";
import { formatFecha, formatNumero } from "@/nucleo/formato";
import { enviarMensaje, type MensajeEnviado } from "@/nucleo/mensajeria";
import { ErrorDeNegocio, type FechaISO } from "@/nucleo/tipos";

import { estadoDeOrden, pendientePorRecibir } from "../dominio/compras";
import {
  aplicarAviso,
  cambiarFechaComprometida,
  leerAvisosSimulados,
  pedidoAbierto,
  pedidosAbiertos,
  resumenDeLectura,
  seguimientoDe,
  type AvisoDePedido,
  type DatosDeSeguimiento,
  type SeguimientoDePedido,
} from "../dominio/pedidos";
import type { OrdenCompra } from "../dominio/tipos";
import { repoOrdenesCompra } from "./repositorios";
import { repoSeguimientosDePedido } from "./repositorios-abasto";

/*
 * Servicios de pedidos y backorder (decisiones 3 a 8 del sub-plan 10b). No
 * consultan permisos (decisión 17): los aplican las pantallas. Los que
 * escriben exigen una sucursal activa antes de escribir nada.
 */

const MENSAJE_SIN_SUCURSAL = "Selecciona una sucursal para operar.";
const ETIQUETA_SEGUIMIENTOS = "Seguimiento de pedidos";

function sucursalActiva(): string {
  const { sucursalActivaId } = contextoDatos();
  if (sucursalActivaId === null) {
    throw new ErrorDeNegocio(MENSAJE_SIN_SUCURSAL);
  }
  return sucursalActivaId;
}

function exigirAbierta(orden: OrdenCompra): void {
  if (pedidoAbierto(orden)) return;
  throw new ErrorDeNegocio(
    estadoDeOrden(orden) === "CANCELADA"
      ? `La orden ${orden.folio} está cancelada: no lleva seguimiento.`
      : `La orden ${orden.folio} ya se recibió completa: su seguimiento está cerrado.`,
  );
}

async function ordenDeLaSucursal(ordenId: string): Promise<OrdenCompra> {
  const orden = await repoOrdenesCompra.obtener(ordenId);
  if (!orden) {
    throw new ErrorDeNegocio(
      "No se encontró la orden de compra. Puede que sea de otra sucursal.",
    );
  }
  return orden;
}

/** Crea el seguimiento con la sucursal de la orden o actualiza el guardado. */
async function guardarSeguimiento(
  orden: Pick<OrdenCompra, "sucursalId">,
  datos: DatosDeSeguimiento,
  guardados: readonly SeguimientoDePedido[],
): Promise<SeguimientoDePedido> {
  const existente = guardados.find((s) => s.ordenId === datos.ordenId);
  return existente
    ? repoSeguimientosDePedido.actualizar(existente.id, datos)
    : repoSeguimientosDePedido.crear({ ...datos, sucursalId: orden.sucursalId });
}

async function registrarEstadoDePedido(
  orden: Pick<OrdenCompra, "id" | "folio">,
  descripcion: string,
): Promise<void> {
  await registrarEvento({
    accion: "ESTADO",
    coleccion: repoSeguimientosDePedido.coleccion,
    etiqueta: ETIQUETA_SEGUIMIENTOS,
    entidadId: orden.id,
    descripcion: `Pedido ${orden.folio}: ${descripcion}`,
  });
}

/**
 * Registra un aviso del pedido: crea el seguimiento si la orden no tiene y
 * mueve etapa y ETA, nunca la fecha comprometida. Trabaja sobre la sucursal
 * activa (decisión 8): quien avisa sobre una orden de otra sucursal, como el
 * portal del proveedor (10c), llama dentro de `conContextoDatos` con la
 * sucursal de la orden.
 */
export async function registrarAvisoDePedido(
  ordenId: string,
  aviso: AvisoDePedido,
): Promise<SeguimientoDePedido> {
  sucursalActiva();
  const orden = await ordenDeLaSucursal(ordenId);
  exigirAbierta(orden);
  const { ahora, usuarioId } = contextoDatos();
  const guardados = await repoSeguimientosDePedido.listarTodas();
  const avisado = aplicarAviso(seguimientoDe(orden, guardados), aviso, ahora, usuarioId);
  const seguimiento = await guardarSeguimiento(orden, avisado, guardados);
  await registrarEstadoDePedido(orden, `aviso registrado (${aviso.texto.trim()})`);
  return seguimiento;
}

/** Cambia la fecha que prometió el proveedor (decisión 5): exige motivo y queda en la bitácora. */
export async function cambiarFechaComprometidaDePedido(
  ordenId: string,
  fecha: FechaISO,
  motivo: string,
): Promise<SeguimientoDePedido> {
  sucursalActiva();
  const orden = await ordenDeLaSucursal(ordenId);
  exigirAbierta(orden);
  const { ahora, usuarioId } = contextoDatos();
  const guardados = await repoSeguimientosDePedido.listarTodas();
  const cambiado = cambiarFechaComprometida(
    seguimientoDe(orden, guardados),
    fecha,
    motivo,
    ahora,
    usuarioId,
  );
  const seguimiento = await guardarSeguimiento(orden, cambiado, guardados);
  await registrarEstadoDePedido(
    orden,
    `fecha comprometida cambiada al ${formatFecha(fecha)} (${motivo.trim()})`,
  );
  return seguimiento;
}

/** Guarda el seguimiento por omisión de los pedidos abiertos de la sucursal que no lo tienen. */
async function completarEnSucursal(
  ordenes: readonly OrdenCompra[],
  guardados: readonly SeguimientoDePedido[],
): Promise<SeguimientoDePedido[]> {
  const conSeguimiento = new Set(guardados.map((s) => s.ordenId));
  const creados: SeguimientoDePedido[] = [];
  for (const orden of pedidosAbiertos(ordenes)) {
    if (conSeguimiento.has(orden.id)) continue;
    creados.push(
      await repoSeguimientosDePedido.crear({
        ...seguimientoDe(orden, []),
        sucursalId: orden.sucursalId,
      }),
    );
  }
  return creados;
}

/**
 * Crea los seguimientos por omisión que falten en la sucursal activa y dice
 * cuántos creó; no lee avisos ni mueve etapas. Es lo que corre la tarea diaria.
 */
export async function completarSeguimientos(): Promise<number> {
  sucursalActiva();
  const [ordenes, guardados] = await Promise.all([
    repoOrdenesCompra.listar(),
    repoSeguimientosDePedido.listarTodas(),
  ]);
  const creados = await completarEnSucursal(ordenes, guardados);
  if (creados.length > 0) {
    await registrarEvento({
      accion: "CREAR",
      coleccion: repoSeguimientosDePedido.coleccion,
      etiqueta: ETIQUETA_SEGUIMIENTOS,
      descripcion: `${creados.length} seguimientos por omisión creados`,
    });
  }
  return creados.length;
}

/**
 * «Buscar actualizaciones» (decisión 7): guarda los seguimientos que falten
 * y aplica la lectura simulada del día a los pedidos abiertos de la sucursal
 * activa. Solo escribe lo que cambia; la segunda vez del día no hay novedades.
 */
export async function buscarActualizaciones(): Promise<string> {
  sucursalActiva();
  const { hoy, ahora } = contextoDatos();
  const ordenes = await repoOrdenesCompra.listar();
  const previos = await repoSeguimientosDePedido.listarTodas();
  await completarEnSucursal(ordenes, previos);
  const guardados = await repoSeguimientosDePedido.listarTodas();
  const lectura = leerAvisosSimulados(guardados, ordenes, hoy, ahora);
  for (const leido of lectura.actualizados) {
    const orden = ordenes.find((o) => o.id === leido.ordenId);
    if (orden) await guardarSeguimiento(orden, leido, guardados);
  }
  const resumen = resumenDeLectura(lectura, ordenes, hoy);
  await registrarEvento({
    accion: "ESTADO",
    coleccion: repoSeguimientosDePedido.coleccion,
    etiqueta: ETIQUETA_SEGUIMIENTOS,
    descripcion: `Búsqueda de actualizaciones de pedidos: ${resumen}`,
  });
  return resumen;
}

/**
 * «Pedir aviso al proveedor»: un correo simulado con el folio de la orden y
 * sus faltantes, con la sucursal de la orden. Sin correo del proveedor, el
 * núcleo lo deja `FALLIDO`.
 */
export async function pedirAvisoAlProveedor(ordenId: string): Promise<MensajeEnviado> {
  const orden = await ordenDeLaSucursal(ordenId);
  exigirAbierta(orden);
  const proveedor = await repoProveedores.obtener(orden.proveedorId);
  const pendientes = new Map(pendientePorRecibir(orden).map((p) => [p.partidaId, p]));
  const faltantes = orden.partidas
    .filter((p) => (pendientes.get(p.id)?.pendiente ?? 0) > 0)
    .map(
      (p) =>
        `${formatNumero(pendientes.get(p.id)?.pendiente ?? 0)} ${p.unidad} de ${p.descripcion}`,
    );
  const mensaje = await enviarMensaje({
    canal: "CORREO",
    destinatario: {
      nombre: proveedor?.contacto ?? proveedor?.nombre ?? orden.proveedorId,
      ...(proveedor?.correo ? { contacto: proveedor.correo } : {}),
    },
    asunto: `Estado del pedido ${orden.folio}`,
    cuerpo:
      `Les pedimos el estado de entrega de la orden ${orden.folio}. ` +
      `Faltan por recibir: ${faltantes.join("; ")}.`,
    origen: {
      modulo: "compras",
      id: orden.id,
      etiqueta: `Orden de compra ${orden.folio}`,
    },
    automatico: false,
    sucursalId: orden.sucursalId,
  });
  await registrarEstadoDePedido(
    orden,
    mensaje.estado === "ENVIADO"
      ? "aviso pedido al proveedor"
      : `el correo al proveedor falló (${mensaje.motivoFalla ?? "sin motivo"})`,
  );
  return mensaje;
}
