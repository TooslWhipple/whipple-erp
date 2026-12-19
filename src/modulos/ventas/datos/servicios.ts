import { repoClientes, rfcEnUso, type Cliente } from "@/modulos/catalogos";
import {
  cancelarCuenta,
  crearCuentaPorCobrar,
  exigirCreditoDeVenta,
  repoCuentasPorCobrar,
  type CuentaPorCobrar,
} from "@/modulos/finanzas";
import { registrarEvento } from "@/nucleo/auditoria/bitacora";
import { contextoDatos } from "@/nucleo/datos/contexto";
import { anioDe, sumarDias } from "@/nucleo/fechas";
import { siguienteFolio } from "@/nucleo/folios";
import { formatMoneda } from "@/nucleo/formato";
import { crearPrng, semillaDeTexto } from "@/nucleo/prng";
import { esRfcValido, normalizarRfc, tipoPersonaDeRfc } from "@/nucleo/rfc";
import { ErrorDeNegocio, type FechaISO, type Moneda } from "@/nucleo/tipos";

import {
  TASAS_IVA_DOCUMENTO,
  cuentasPorFactura,
  subtotalNeto,
  totalesDeDocumento,
  transicionValidaCotizacion,
  transicionValidaPedido,
  uuidDeFactura,
} from "../dominio/documentos";
import { ETIQUETA_ETAPA, prospectoActivo } from "../dominio/prospectos";
import { solicitudVencida } from "../dominio/solicitudes";
import type {
  ActividadProspecto,
  Cotizacion,
  CotizacionSolicitud,
  EntradaLineaSolicitud,
  EstadoCotizacion,
  EtapaProspecto,
  FacturaVenta,
  MetaVendedor,
  OrigenProspecto,
  PartidaVenta,
  Pedido,
  Prospecto,
  SolicitudCotizacion,
} from "../dominio/tipos";
import {
  repoCotizaciones,
  repoCotizacionesSolicitud,
  repoFacturasVenta,
  repoMetas,
  repoPedidos,
  repoProspectos,
  repoSolicitudes,
} from "./repositorios";
import { modelosAlAzar, partidasDeSolicitud } from "./semillas";
import { exigirAprobacionDeCotizacion } from "./servicios-aprobacion";
import { proponerAvisoDePedido } from "./servicios-comercial";
import { acumularPuntosDeFactura } from "./servicios-puntos";

/** Días de crédito de un cliente creado al ganar un prospecto. */
export const DIAS_CREDITO_POR_OMISION = 30;

export const MENSAJE_SUCURSAL_DEL_PEDIDO =
  "Cambia a la sucursal del pedido para facturarlo.";
export const MENSAJE_COTIZACION_SIN_CLIENTE =
  "Liga la cotización a un cliente antes de crear el pedido.";

/** Quita las llaves con `undefined`, para no guardar campos vacíos. */
function sinIndefinidos<T extends object>(objeto: T): T {
  return Object.fromEntries(
    Object.entries(objeto).filter(([, valor]) => valor !== undefined),
  ) as T;
}

async function obtenerOFallar<T>(
  buscar: Promise<T | undefined>,
  mensaje: string,
): Promise<T> {
  const encontrado = await buscar;
  if (!encontrado) {
    throw new ErrorDeNegocio(mensaje);
  }
  return encontrado;
}

/* ------------------------------------------------------------------ prospectos */

export interface EntradaProspecto {
  empresa: string;
  contacto: string;
  telefono?: string;
  correo?: string;
  origen: OrigenProspecto;
  valorEstimado: number;
  vendedorId: string;
}

function validarProspecto(entrada: Partial<EntradaProspecto>): void {
  if (entrada.empresa !== undefined && entrada.empresa.trim() === "") {
    throw new ErrorDeNegocio("Escribe el nombre de la empresa.");
  }
  if (
    entrada.valorEstimado !== undefined &&
    (!Number.isFinite(entrada.valorEstimado) || entrada.valorEstimado < 0)
  ) {
    throw new ErrorDeNegocio("El valor estimado no puede ser negativo.");
  }
}

function obtenerProspecto(id: string): Promise<Prospecto> {
  return obtenerOFallar(
    repoProspectos.obtener(id),
    "No se encontró el prospecto. Puede que sea de otra sucursal.",
  );
}

function prospectoVivo(prospecto: Prospecto): void {
  if (!prospectoActivo(prospecto)) {
    throw new ErrorDeNegocio("El prospecto ya se cerró: no admite cambios de etapa.");
  }
}

export async function crearProspecto(entrada: EntradaProspecto): Promise<Prospecto> {
  validarProspecto(entrada);
  return repoProspectos.crear(
    sinIndefinidos({
      ...entrada,
      empresa: entrada.empresa.trim(),
      etapa: "NUEVO" as const,
      actividad: [],
    }),
  );
}

export async function editarProspecto(
  id: string,
  cambios: Partial<EntradaProspecto>,
): Promise<Prospecto> {
  await obtenerProspecto(id);
  validarProspecto(cambios);
  return repoProspectos.actualizar(id, cambios);
}

/** Mueve un prospecto vivo a otra etapa abierta; ganar y perder tienen su propio servicio. */
export async function moverProspecto(
  id: string,
  etapa: EtapaProspecto,
): Promise<Prospecto> {
  const prospecto = await obtenerProspecto(id);
  prospectoVivo(prospecto);
  if (etapa === "GANADO" || etapa === "PERDIDO") {
    throw new ErrorDeNegocio("Para cerrar un prospecto usa Ganar o Marcar perdido.");
  }
  const actualizado = await repoProspectos.actualizar(id, { etapa });
  await registrarEvento({
    accion: "ESTADO",
    coleccion: repoProspectos.coleccion,
    etiqueta: "Prospectos",
    entidadId: id,
    descripcion: `${prospecto.empresa} pasó a ${ETIQUETA_ETAPA[etapa]}`,
  });
  return actualizado;
}

/** Registra un contacto; un prospecto nuevo pasa a contactado. */
export async function registrarContacto(
  id: string,
  actividad: ActividadProspecto,
): Promise<Prospecto> {
  const prospecto = await obtenerProspecto(id);
  prospectoVivo(prospecto);
  if (actividad.fecha > contextoDatos().hoy) {
    throw new ErrorDeNegocio("La fecha del contacto no puede ser futura.");
  }
  if (actividad.nota.trim() === "") {
    throw new ErrorDeNegocio("Escribe qué se habló en el contacto.");
  }
  return repoProspectos.actualizar(id, {
    actividad: [...prospecto.actividad, { ...actividad, nota: actividad.nota.trim() }],
    ...(prospecto.etapa === "NUEVO" ? { etapa: "CONTACTADO" as const } : {}),
  });
}

export async function marcarPerdido(id: string, motivo: string): Promise<Prospecto> {
  const prospecto = await obtenerProspecto(id);
  prospectoVivo(prospecto);
  if (motivo.trim() === "") {
    throw new ErrorDeNegocio("Escribe el motivo por el que se perdió.");
  }
  const actualizado = await repoProspectos.actualizar(id, {
    etapa: "PERDIDO",
    motivoPerdida: motivo.trim(),
    fechaCierre: contextoDatos().hoy,
  });
  await registrarEvento({
    accion: "ESTADO",
    coleccion: repoProspectos.coleccion,
    etiqueta: "Prospectos",
    entidadId: id,
    descripcion: `${prospecto.empresa} se marcó como perdido`,
  });
  return actualizado;
}

export interface ClienteDeProspecto {
  rfc: string;
  diasCredito?: number;
}

/**
 * Gana un prospecto (decisión 6). Si no tiene cliente ligado y se pide, crea el
 * cliente con sus datos: RFC normalizado y único, tipo de persona deducido del
 * RFC, días de crédito por omisión y el vendedor del prospecto.
 */
export async function ganarProspecto(
  id: string,
  opciones: { crearCliente?: ClienteDeProspecto } = {},
): Promise<{ prospecto: Prospecto; cliente?: Cliente }> {
  const prospecto = await obtenerProspecto(id);
  prospectoVivo(prospecto);
  let cliente: Cliente | undefined;
  if (opciones.crearCliente && prospecto.clienteId === undefined) {
    const rfc = normalizarRfc(opciones.crearCliente.rfc);
    if (!esRfcValido(rfc)) {
      throw new ErrorDeNegocio(
        "El RFC no tiene un formato válido: 3 o 4 letras, la fecha AAMMDD y la homoclave.",
      );
    }
    if (rfcEnUso(rfc, await repoClientes.listarTodas())) {
      throw new ErrorDeNegocio("Ya hay un cliente con ese RFC.");
    }
    cliente = await repoClientes.crear(
      sinIndefinidos({
        nombre: prospecto.empresa,
        rfc,
        tipoPersona: tipoPersonaDeRfc(rfc),
        correo: prospecto.correo,
        telefono: prospecto.telefono,
        contacto: prospecto.contacto,
        diasCredito: opciones.crearCliente.diasCredito ?? DIAS_CREDITO_POR_OMISION,
        vendedorId: prospecto.vendedorId,
        activo: true,
      }),
    );
  }
  const actualizado = await repoProspectos.actualizar(id, {
    etapa: "GANADO",
    fechaCierre: contextoDatos().hoy,
    ...(cliente ? { clienteId: cliente.id } : {}),
  });
  await registrarEvento({
    accion: "ESTADO",
    coleccion: repoProspectos.coleccion,
    etiqueta: "Prospectos",
    entidadId: id,
    descripcion: `${prospecto.empresa} se ganó`,
  });
  return { prospecto: actualizado, cliente };
}

/* ------------------------------------------------------------------ documentos */

function validarPartidas(partidas: readonly PartidaVenta[], tasaIva: number): void {
  if (partidas.length === 0) {
    throw new ErrorDeNegocio("Agrega al menos una partida.");
  }
  for (const partida of partidas) {
    if (partida.descripcion.trim() === "") {
      throw new ErrorDeNegocio("Cada partida necesita una descripción.");
    }
    if (!Number.isFinite(partida.cantidad) || partida.cantidad <= 0) {
      throw new ErrorDeNegocio("La cantidad de cada partida debe ser mayor que cero.");
    }
    if (!Number.isFinite(partida.precioUnitario) || partida.precioUnitario < 0) {
      throw new ErrorDeNegocio("El precio de una partida no puede ser negativo.");
    }
    if (
      !Number.isFinite(partida.descuento) ||
      partida.descuento < 0 ||
      partida.descuento > 100
    ) {
      throw new ErrorDeNegocio("El descuento va de 0 a 100%.");
    }
  }
  if (!TASAS_IVA_DOCUMENTO.includes(tasaIva)) {
    throw new ErrorDeNegocio("La tasa de IVA debe ser 16, 8 o 0%.");
  }
}

/* ------------------------------------------------------------------ cotizaciones */

export interface EntradaCotizacion {
  clienteId?: string;
  prospectoId?: string;
  vendedorId: string;
  fecha: FechaISO;
  vigencia: FechaISO;
  partidas: PartidaVenta[];
  tasaIva: number;
  notas?: string;
}

function obtenerCotizacion(id: string): Promise<Cotizacion> {
  return obtenerOFallar(
    repoCotizaciones.obtener(id),
    "No se encontró la cotización. Puede que sea de otra sucursal.",
  );
}

/** Crea un borrador (folio de la serie COT) o edita uno existente. */
export async function guardarCotizacion(
  entrada: EntradaCotizacion,
  id?: string,
): Promise<Cotizacion> {
  if (!entrada.clienteId && !entrada.prospectoId) {
    throw new ErrorDeNegocio("Elige un cliente o un prospecto.");
  }
  if (entrada.vigencia < entrada.fecha) {
    throw new ErrorDeNegocio("La vigencia no puede ser anterior a la fecha.");
  }
  validarPartidas(entrada.partidas, entrada.tasaIva);
  const datos = sinIndefinidos({
    ...entrada,
    clienteId: entrada.clienteId || undefined,
    prospectoId: entrada.clienteId ? undefined : entrada.prospectoId,
    notas: entrada.notas?.trim() || undefined,
    ...totalesDeDocumento(entrada.partidas, entrada.tasaIva),
  });
  if (id !== undefined) {
    const actual = await obtenerCotizacion(id);
    if (actual.estado !== "BORRADOR") {
      throw new ErrorDeNegocio("Solo se edita una cotización en borrador.");
    }
    return repoCotizaciones.actualizar(id, {
      ...datos,
      clienteId: datos.clienteId,
      prospectoId: datos.prospectoId,
      notas: datos.notas,
    });
  }
  const folio = siguienteFolio(
    "COT",
    (await repoCotizaciones.listarTodas()).map((c) => c.folio),
    anioDe(entrada.fecha),
  );
  return repoCotizaciones.crear({ ...datos, folio, estado: "BORRADOR" });
}

async function cambiarEstadoCotizacion(
  id: string,
  destino: EstadoCotizacion,
  extra: Partial<Cotizacion> = {},
): Promise<Cotizacion> {
  const cotizacion = await obtenerCotizacion(id);
  const { hoy } = contextoDatos();
  if (!transicionValidaCotizacion(cotizacion, destino, hoy)) {
    throw new ErrorDeNegocio(
      destino === "ACEPTADA" && cotizacion.estado === "ENVIADA"
        ? "La cotización venció: no se puede aceptar."
        : "La cotización no admite ese cambio en su estado actual.",
    );
  }
  const actualizada = await repoCotizaciones.actualizar(id, {
    ...extra,
    estado: destino,
  });
  await registrarEvento({
    accion: "ESTADO",
    coleccion: repoCotizaciones.coleccion,
    etiqueta: "Cotizaciones",
    entidadId: id,
    descripcion: `Cotización ${cotizacion.folio}: ${destino.toLowerCase()}`,
  });
  return actualizada;
}

/** Envía un borrador; una cotización del cotizador exige antes su aprobación (decisión 5 del 13). */
export async function enviarCotizacion(id: string): Promise<Cotizacion> {
  await exigirAprobacionDeCotizacion(id);
  return cambiarEstadoCotizacion(id, "ENVIADA");
}

export function aceptarCotizacion(id: string): Promise<Cotizacion> {
  return cambiarEstadoCotizacion(id, "ACEPTADA");
}

export async function rechazarCotizacion(
  id: string,
  motivo: string,
): Promise<Cotizacion> {
  if (motivo.trim() === "") {
    throw new ErrorDeNegocio("Escribe el motivo del rechazo.");
  }
  return cambiarEstadoCotizacion(id, "RECHAZADA", { motivoRechazo: motivo.trim() });
}

export async function eliminarCotizacion(id: string): Promise<void> {
  const cotizacion = await obtenerCotizacion(id);
  if (cotizacion.estado !== "BORRADOR") {
    throw new ErrorDeNegocio("Solo se elimina una cotización en borrador.");
  }
  await repoCotizaciones.eliminar(id);
}

/* ------------------------------------------------------------------ pedidos */

export interface EntradaPedido {
  clienteId: string;
  vendedorId: string;
  fecha: FechaISO;
  fechaEntrega?: FechaISO;
  referenciaCliente?: string;
  partidas: PartidaVenta[];
  tasaIva: number;
  notas?: string;
}

function obtenerPedido(id: string): Promise<Pedido> {
  return obtenerOFallar(
    repoPedidos.obtener(id),
    "No se encontró el pedido. Puede que sea de otra sucursal.",
  );
}

async function nuevoPedido(
  entrada: EntradaPedido & { cotizacionId?: string; sucursalId?: string },
): Promise<Pedido> {
  if (!entrada.clienteId) {
    throw new ErrorDeNegocio("Elige el cliente del pedido.");
  }
  if (entrada.fechaEntrega !== undefined && entrada.fechaEntrega < entrada.fecha) {
    throw new ErrorDeNegocio("La entrega no puede ser anterior a la fecha del pedido.");
  }
  validarPartidas(entrada.partidas, entrada.tasaIva);
  const totales = totalesDeDocumento(entrada.partidas, entrada.tasaIva);
  if (totales.total <= 0) {
    throw new ErrorDeNegocio("El total del pedido debe ser mayor que cero.");
  }
  await exigirCreditoDeVenta({ clienteId: entrada.clienteId, total: totales.total });
  const folio = siguienteFolio(
    "PED",
    (await repoPedidos.listarTodas()).map((p) => p.folio),
    anioDe(entrada.fecha),
  );
  const pedido = await repoPedidos.crear(
    sinIndefinidos({
      ...entrada,
      referenciaCliente: entrada.referenciaCliente?.trim() || undefined,
      notas: entrada.notas?.trim() || undefined,
      ...totales,
      folio,
      estado: "ABIERTO" as const,
    }),
  );
  await proponerAvisoDePedido("PEDIDO_CREADO", pedido);
  return pedido;
}

/** Pedido directo, con folio de la serie PED. */
export function crearPedido(entrada: EntradaPedido): Promise<Pedido> {
  return nuevoPedido(entrada);
}

/**
 * Pedido de una cotización aceptada (decisión 18): exige cliente, y una
 * cotización con un pedido no cancelado no da otro.
 */
export async function crearPedidoDeCotizacion(
  cotizacionId: string,
  extra: Pick<EntradaPedido, "fechaEntrega" | "referenciaCliente"> = {},
): Promise<Pedido> {
  const cotizacion = await obtenerCotizacion(cotizacionId);
  if (cotizacion.estado !== "ACEPTADA") {
    throw new ErrorDeNegocio("Solo se crea un pedido de una cotización aceptada.");
  }
  if (!cotizacion.clienteId) {
    throw new ErrorDeNegocio(MENSAJE_COTIZACION_SIN_CLIENTE);
  }
  const yaTiene = (await repoPedidos.listarTodas()).some(
    (p) => p.cotizacionId === cotizacionId && p.estado !== "CANCELADO",
  );
  if (yaTiene) {
    throw new ErrorDeNegocio("Esta cotización ya tiene un pedido.");
  }
  return nuevoPedido({
    clienteId: cotizacion.clienteId,
    vendedorId: cotizacion.vendedorId,
    fecha: contextoDatos().hoy,
    ...extra,
    partidas: cotizacion.partidas.map((p) => ({ ...p })),
    tasaIva: cotizacion.tasaIva,
    notas: cotizacion.notas,
    cotizacionId,
    sucursalId: cotizacion.sucursalId,
  });
}

export async function cancelarPedido(id: string): Promise<Pedido> {
  const pedido = await obtenerPedido(id);
  if (!transicionValidaPedido(pedido.estado, "CANCELADO")) {
    throw new ErrorDeNegocio("Solo se cancela un pedido abierto.");
  }
  const actualizado = await repoPedidos.actualizar(id, { estado: "CANCELADO" });
  await registrarEvento({
    accion: "ESTADO",
    coleccion: repoPedidos.coleccion,
    etiqueta: "Pedidos",
    entidadId: id,
    descripcion: `Pedido ${pedido.folio} cancelado`,
  });
  await proponerAvisoDePedido("PEDIDO_CANCELADO", actualizado);
  return actualizado;
}

/* ------------------------------------------------------------------ facturas */

/** Siguiente folio de la serie A, contando facturas y cuentas por cobrar de todo el ERP. */
async function siguienteFolioDeFactura(anio: number): Promise<string> {
  const folios = [
    ...(await repoFacturasVenta.listarTodas()).map((f) => f.folio),
    ...(await repoCuentasPorCobrar.listarTodas()).map((c) => c.folio),
  ];
  return siguienteFolio("A", folios, anio);
}

/**
 * Emite la factura de un pedido abierto (decisión 4): crea la factura, luego su
 * cuenta por cobrar y, si la cuenta no se crea, borra la factura y relanza el
 * error. Al final marca el pedido como facturado.
 */
export async function emitirFactura(
  pedidoId: string,
): Promise<{ factura: FacturaVenta; cuenta: CuentaPorCobrar }> {
  const pedido = await obtenerPedido(pedidoId);
  if (pedido.estado !== "ABIERTO") {
    throw new ErrorDeNegocio("Solo se factura un pedido abierto.");
  }
  const { sucursalActivaId, hoy } = contextoDatos();
  if (sucursalActivaId !== pedido.sucursalId) {
    throw new ErrorDeNegocio(MENSAJE_SUCURSAL_DEL_PEDIDO);
  }
  await exigirCreditoDeVenta({ clienteId: pedido.clienteId, total: pedido.total });
  const folio = await siguienteFolioDeFactura(anioDe(hoy));
  const uuid = uuidDeFactura(crearPrng(semillaDeTexto(folio)));
  const factura = await repoFacturasVenta.crear({
    serie: "A",
    folio,
    fecha: hoy,
    clienteId: pedido.clienteId,
    vendedorId: pedido.vendedorId,
    pedidoId: pedido.id,
    partidas: pedido.partidas.map((p) => ({ ...p })),
    tasaIva: pedido.tasaIva,
    subtotal: pedido.subtotal,
    descuento: pedido.descuento,
    iva: pedido.iva,
    total: pedido.total,
    moneda: "MXN",
    uuid,
    estado: "VIGENTE",
    sucursalId: pedido.sucursalId,
  });
  let cuenta: CuentaPorCobrar;
  try {
    cuenta = await crearCuentaPorCobrar({
      clienteId: pedido.clienteId,
      folio,
      descripcion: `Factura ${folio} del pedido ${pedido.folio}`,
      fechaEmision: hoy,
      subtotal: subtotalNeto(factura),
      iva: factura.iva,
      moneda: "MXN",
      origen: "FACTURA_VENTA",
      origenId: factura.id,
      uuidFiscal: uuid,
    });
  } catch (error) {
    await repoFacturasVenta.eliminar(factura.id);
    throw error;
  }
  const facturado = await repoPedidos.actualizar(pedido.id, {
    estado: "FACTURADO",
    facturaId: factura.id,
  });
  await registrarEvento({
    accion: "ESTADO",
    coleccion: repoFacturasVenta.coleccion,
    etiqueta: "Facturas de venta",
    entidadId: factura.id,
    descripcion: `Factura ${folio} emitida por ${formatMoneda(factura.total)}`,
  });
  await proponerAvisoDePedido("PEDIDO_FACTURADO", facturado, factura);
  // Programa de puntos (sub-plan 13): quien factura aquí no vuelve a acumular la venta.
  await acumularPuntosDeFactura(factura);
  return { factura, cuenta };
}

/** La cuenta por cobrar de una factura: la que la tiene como `origenId`. */
export async function cuentaDeFactura(
  facturaId: string,
): Promise<CuentaPorCobrar | undefined> {
  return cuentasPorFactura(await repoCuentasPorCobrar.listarTodas()).get(facturaId);
}

/**
 * Cancela una factura (decisión 5): cancela su cuenta por cobrar (se rechaza si
 * tiene cobros, con el mensaje de finanzas) y el pedido vuelve a abierto.
 */
export async function cancelarFactura(facturaId: string): Promise<FacturaVenta> {
  const factura = await obtenerOFallar(
    repoFacturasVenta.obtener(facturaId),
    "No se encontró la factura. Puede que sea de otra sucursal.",
  );
  if (factura.estado === "CANCELADA") {
    throw new ErrorDeNegocio("La factura ya está cancelada.");
  }
  if (contextoDatos().sucursalActivaId !== factura.sucursalId) {
    throw new ErrorDeNegocio("Cambia a la sucursal de la factura para cancelarla.");
  }
  const cuenta = await cuentaDeFactura(facturaId);
  if (cuenta && !cuenta.cancelada) {
    await cancelarCuenta("COBRAR", cuenta.id);
  }
  const cancelada = await repoFacturasVenta.actualizar(facturaId, {
    estado: "CANCELADA",
  });
  if (factura.pedidoId) {
    const pedido = await repoPedidos.obtener(factura.pedidoId);
    if (pedido && transicionValidaPedido(pedido.estado, "ABIERTO")) {
      await repoPedidos.actualizar(pedido.id, {
        estado: "ABIERTO",
        facturaId: undefined,
      });
    }
  }
  await registrarEvento({
    accion: "ESTADO",
    coleccion: repoFacturasVenta.coleccion,
    etiqueta: "Facturas de venta",
    entidadId: facturaId,
    descripcion: `Factura ${factura.folio} cancelada`,
  });
  return cancelada;
}

/* ------------------------------------------------------------------ metas */

/** Fija la meta mensual de un vendedor para un año; crea o actualiza su fila. */
export async function fijarMeta(
  entrada: Pick<MetaVendedor, "vendedorId" | "anio" | "metaMensual">,
): Promise<MetaVendedor> {
  if (!Number.isFinite(entrada.metaMensual) || entrada.metaMensual <= 0) {
    throw new ErrorDeNegocio("La meta mensual debe ser mayor que cero.");
  }
  const existente = (await repoMetas.listarTodas()).find(
    (meta) => meta.vendedorId === entrada.vendedorId && meta.anio === entrada.anio,
  );
  return existente
    ? repoMetas.actualizar(existente.id, { metaMensual: entrada.metaMensual })
    : repoMetas.crear(entrada);
}

/* ------------------------------------------------------------------ solicitudes */

export interface EntradaCotizacionSolicitud {
  solicitudId: string;
  moneda: Moneda;
  tipoCambio: number;
  margen: number;
  tasaIva: number;
  lineas: (EntradaLineaSolicitud & { numeroPartida: number })[];
}

/**
 * Cotiza una solicitud (decisión 14): se rechaza si venció o si ya tiene
 * cotización. Una línea por partida; la cantidad sale de la solicitud.
 */
export async function cotizarSolicitud(
  entrada: EntradaCotizacionSolicitud,
): Promise<CotizacionSolicitud> {
  const solicitud = await obtenerOFallar(
    repoSolicitudes.obtener(entrada.solicitudId),
    "No se encontró la solicitud. Puede que sea de otra sucursal.",
  );
  const { hoy } = contextoDatos();
  const yaCotizada = (await repoCotizacionesSolicitud.listarTodas()).some(
    (c) => c.solicitudId === solicitud.id,
  );
  if (yaCotizada) {
    throw new ErrorDeNegocio("Esta solicitud ya se cotizó.");
  }
  if (solicitudVencida(solicitud, hoy)) {
    throw new ErrorDeNegocio("La solicitud venció: ya no se puede cotizar.");
  }
  if (!Number.isFinite(entrada.margen) || entrada.margen < 0 || entrada.margen >= 1) {
    throw new ErrorDeNegocio("El margen va de 0 a menos de 100%.");
  }
  if (entrada.moneda === "USD" && !(entrada.tipoCambio > 0)) {
    throw new ErrorDeNegocio("Escribe el tipo de cambio.");
  }
  if (!Number.isFinite(entrada.tasaIva) || entrada.tasaIva < 0 || entrada.tasaIva >= 1) {
    throw new ErrorDeNegocio("La tasa de IVA no es válida.");
  }
  const lineas = solicitud.partidas.map((partida) => {
    const linea = entrada.lineas.find((l) => l.numeroPartida === partida.numero);
    if (!linea) {
      throw new ErrorDeNegocio(`Falta cotizar la partida ${partida.numero}.`);
    }
    const importes = [
      linea.costoUnitario,
      linea.impuestoImportacion,
      linea.impuestoProducto,
      linea.costoEnvio,
    ];
    if (importes.some((valor) => !Number.isFinite(valor) || valor < 0)) {
      throw new ErrorDeNegocio(`Revisa los costos de la partida ${partida.numero}.`);
    }
    return { ...linea, numeroPartida: partida.numero, cantidad: partida.cantidad };
  });
  const cotizacion = await repoCotizacionesSolicitud.crear({
    solicitudId: solicitud.id,
    fecha: hoy,
    moneda: entrada.moneda,
    tipoCambio: entrada.moneda === "USD" ? entrada.tipoCambio : 1,
    margen: entrada.margen,
    tasaIva: entrada.tasaIva,
    lineas,
    sucursalId: solicitud.sucursalId,
  });
  await registrarEvento({
    accion: "ESTADO",
    coleccion: repoSolicitudes.coleccion,
    etiqueta: "Solicitudes de cliente",
    entidadId: solicitud.id,
    descripcion: `Solicitud ${solicitud.folio} cotizada`,
  });
  return cotizacion;
}

/** Solicitudes nuevas que llegan con "Simular": una urgente y dos a tiempo. */
const SOLICITUDES_SIMULADAS = 3;

/** Simula que el portal recibió solicitudes nuevas; quedan en la sucursal activa. */
export async function simularSolicitudes(): Promise<SolicitudCotizacion[]> {
  const { sucursalActivaId, hoy, ahora } = contextoDatos();
  if (sucursalActivaId === null) {
    throw new ErrorDeNegocio("Selecciona una sucursal para operar.");
  }
  const existentes = await repoSolicitudes.listarTodas();
  const clientes = (await repoClientes.listarTodas()).filter((c) => c.activo);
  if (clientes.length === 0) {
    throw new ErrorDeNegocio("Registra al menos un cliente para simular solicitudes.");
  }
  const prng = crearPrng(semillaDeTexto(`${ahora}-${existentes.length}`));
  const folios = existentes.map((s) => s.folio);
  const creadas: SolicitudCotizacion[] = [];
  for (let i = 0; i < SOLICITUDES_SIMULADAS; i++) {
    const urgente = i === 0;
    const folio = siguienteFolio("SOL", folios, anioDe(hoy));
    folios.push(folio);
    creadas.push(
      await repoSolicitudes.crear({
        folio,
        clienteId: prng.elegir(clientes).id,
        fecha: hoy,
        vigencia: sumarDias(hoy, urgente ? prng.entero(3, 6) : prng.entero(7, 14)),
        partidas: partidasDeSolicitud(
          prng,
          hoy,
          modelosAlAzar(prng, prng.entero(1, 4)),
          urgente,
        ),
        sucursalId: sucursalActivaId,
      }),
    );
  }
  return creadas;
}
