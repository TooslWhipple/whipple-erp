import { repoClientes, type Cliente } from "@/modulos/catalogos";
import { registrarEvento } from "@/nucleo/auditoria/bitacora";
import { contextoDatos } from "@/nucleo/datos/contexto";
import { enviarMensaje } from "@/nucleo/mensajeria";
import { solucionPrendida } from "@/nucleo/modulos/solucion-prendida";
import { repoUsuarios } from "@/nucleo/sesion/repositorios";
import { ErrorDeNegocio, type FechaISO } from "@/nucleo/tipos";

import {
  ETIQUETA_EVENTO_DE_AVISO,
  PLANTILLAS_POR_OMISION,
  borradorAbiertoDe,
  cotizacionAvisable,
  cuerpoDeAviso,
  motivoSinEnvio,
  nombreDeSaludo,
  variablesNoPermitidas,
  type AvisoWhatsapp,
  type DatosDeAviso,
  type EventoDeAviso,
  type PlantillaDeAviso,
} from "../dominio/avisos";
import type { ContactoDeCliente } from "../dominio/contactos";
import type { FacturaVenta, Pedido, TipoActividad } from "../dominio/tipos";
import { repoCotizaciones, repoProspectos } from "./repositorios";
import {
  repoActividadesHechas,
  repoAvisos,
  repoContactosDeCliente,
  repoPlantillasDeAviso,
  type ActividadHecha,
} from "./repositorios-comercial";

/*
 * Servicios comerciales del sub-plan 08 del catálogo 88: contactos con el
 * cliente, avisos por WhatsApp (borrador que el usuario revisa y envía; nada
 * sale solo), plantillas y actividades hechas de la agenda.
 */

const MENSAJE_AVISO_NO_ENCONTRADO =
  "No se encontró el aviso. Puede que sea de otra sucursal.";

/* ------------------------------------------------------------------ contactos */

export interface EntradaContactoDeCliente {
  clienteId: string;
  tipo: TipoActividad;
  nota: string;
  /** Por omisión, hoy. */
  fecha?: FechaISO;
}

/** Registra una llamada, visita, WhatsApp o correo con un cliente, a nombre de quien lo registra. */
export async function registrarContactoDeCliente(
  entrada: EntradaContactoDeCliente,
): Promise<ContactoDeCliente> {
  const { hoy, usuarioId } = contextoDatos();
  const fecha = entrada.fecha ?? hoy;
  if (fecha > hoy) {
    throw new ErrorDeNegocio("La fecha del contacto no puede ser futura.");
  }
  if (entrada.nota.trim() === "") {
    throw new ErrorDeNegocio("Escribe qué se habló en el contacto.");
  }
  if (!(await repoClientes.obtener(entrada.clienteId))) {
    throw new ErrorDeNegocio("No se encontró el cliente.");
  }
  return repoContactosDeCliente.crear({
    clienteId: entrada.clienteId,
    fecha,
    tipo: entrada.tipo,
    nota: entrada.nota.trim(),
    vendedorId: usuarioId,
  });
}

/* ------------------------------------------------------------------ avisos */

async function plantillaDe(
  evento: EventoDeAviso,
): Promise<Pick<PlantillaDeAviso, "evento" | "cuerpo">> {
  const guardada = (await repoPlantillasDeAviso.listarTodas()).find(
    (plantilla) => plantilla.evento === evento,
  );
  const plantilla = guardada ?? PLANTILLAS_POR_OMISION.find((p) => p.evento === evento);
  if (!plantilla) {
    throw new ErrorDeNegocio("No hay plantilla para este aviso.");
  }
  return plantilla;
}

async function nombreDeVendedor(vendedorId: string): Promise<string> {
  const usuario = await repoUsuarios.obtener(vendedorId);
  return usuario?.nombre ?? "Tu asesor";
}

interface Destinatario {
  nombre: string;
  contacto?: string;
  telefono?: string;
  clienteId?: string;
}

function destinatarioDeCliente(cliente: Cliente): Destinatario {
  return {
    nombre: cliente.nombre,
    contacto: cliente.contacto,
    telefono: cliente.telefono,
    clienteId: cliente.id,
  };
}

async function crearBorrador(entrada: {
  evento: EventoDeAviso;
  origen: AvisoWhatsapp["origen"];
  destinatario: Destinatario;
  datos: Omit<DatosDeAviso, "cliente" | "vendedor">;
  vendedorId: string;
  sucursalId?: string;
}): Promise<AvisoWhatsapp> {
  const plantilla = await plantillaDe(entrada.evento);
  const { destinatario } = entrada;
  return repoAvisos.crear({
    evento: entrada.evento,
    estado: "BORRADOR",
    origen: entrada.origen,
    ...(destinatario.clienteId ? { clienteId: destinatario.clienteId } : {}),
    destinatario: destinatario.nombre,
    ...(destinatario.telefono?.trim() ? { telefono: destinatario.telefono } : {}),
    cuerpo: cuerpoDeAviso(plantilla, {
      ...entrada.datos,
      cliente: nombreDeSaludo(destinatario),
      vendedor: await nombreDeVendedor(entrada.vendedorId),
    }),
    vendedorId: entrada.vendedorId,
    ...(entrada.sucursalId ? { sucursalId: entrada.sucursalId } : {}),
  });
}

/** El borrador abierto del mismo evento y documento, si ya lo hay. */
async function borradorAbierto(
  evento: EventoDeAviso,
  origenId: string,
): Promise<AvisoWhatsapp | undefined> {
  return borradorAbiertoDe(await repoAvisos.listarTodas(), evento, origenId);
}

/**
 * Propone el aviso de un cambio de un pedido (decisión 11). Solo actúa con
 * `avisos-por-whatsapp` y `ventas-y-crm` prendidas y si no hay ya un borrador
 * del mismo evento y pedido. Solo lee y crea un borrador: una venta nunca
 * falla por un aviso.
 */
export async function proponerAvisoDePedido(
  evento: Extract<
    EventoDeAviso,
    "PEDIDO_CREADO" | "PEDIDO_FACTURADO" | "PEDIDO_CANCELADO"
  >,
  pedido: Pedido,
  factura?: FacturaVenta,
): Promise<AvisoWhatsapp | undefined> {
  const [conAvisos, conVentas] = await Promise.all([
    solucionPrendida("avisos-por-whatsapp"),
    solucionPrendida("ventas-y-crm"),
  ]);
  if (!conAvisos || !conVentas || (await borradorAbierto(evento, pedido.id))) {
    return undefined;
  }
  const cliente = await repoClientes.obtener(pedido.clienteId);
  if (!cliente) {
    return undefined;
  }
  return crearBorrador({
    evento,
    origen: { tipo: "PEDIDO", id: pedido.id, folio: pedido.folio },
    destinatario: destinatarioDeCliente(cliente),
    datos: {
      folio: pedido.folio,
      total: pedido.total,
      ...(pedido.fechaEntrega ? { entrega: pedido.fechaEntrega } : {}),
      ...(factura ? { factura: factura.folio } : {}),
    },
    vendedorId: pedido.vendedorId,
    sucursalId: pedido.sucursalId,
  });
}

/** Borrador para compartir una cotización enviada o aceptada y vigente, al cliente o al prospecto. */
export async function proponerAvisoDeCotizacion(
  cotizacionId: string,
): Promise<AvisoWhatsapp> {
  const cotizacion = (await repoCotizaciones.listarTodas()).find(
    (c) => c.id === cotizacionId,
  );
  if (!cotizacion) {
    throw new ErrorDeNegocio("No se encontró la cotización.");
  }
  if (!cotizacionAvisable(cotizacion, contextoDatos().hoy)) {
    throw new ErrorDeNegocio(
      "Solo se avisa una cotización enviada o aceptada y vigente.",
    );
  }
  const abierto = await borradorAbierto("COTIZACION", cotizacion.id);
  if (abierto) {
    return abierto;
  }
  let destinatario: Destinatario | undefined;
  if (cotizacion.clienteId) {
    const cliente = await repoClientes.obtener(cotizacion.clienteId);
    destinatario = cliente ? destinatarioDeCliente(cliente) : undefined;
  } else if (cotizacion.prospectoId) {
    const prospecto = (await repoProspectos.listarTodas()).find(
      (p) => p.id === cotizacion.prospectoId,
    );
    destinatario = prospecto
      ? {
          nombre: prospecto.empresa,
          contacto: prospecto.contacto,
          telefono: prospecto.telefono,
        }
      : undefined;
  }
  if (!destinatario) {
    throw new ErrorDeNegocio(
      "La cotización no tiene cliente ni prospecto a quien avisar.",
    );
  }
  return crearBorrador({
    evento: "COTIZACION",
    origen: { tipo: "COTIZACION", id: cotizacion.id, folio: cotizacion.folio },
    destinatario,
    datos: {
      folio: cotizacion.folio,
      total: cotizacion.total,
      vigencia: cotizacion.vigencia,
    },
    vendedorId: cotizacion.vendedorId,
    sucursalId: cotizacion.sucursalId,
  });
}

/**
 * Borrador de seguimiento a un cliente, a nombre de quien lo redacta y en la
 * sucursal activa (con «Todas» elegido, el repositorio pide elegir una).
 */
export async function proponerAvisoDeSeguimiento(
  clienteId: string,
): Promise<AvisoWhatsapp> {
  const cliente = await repoClientes.obtener(clienteId);
  if (!cliente) {
    throw new ErrorDeNegocio("No se encontró el cliente.");
  }
  if (!cliente.activo) {
    throw new ErrorDeNegocio("El cliente está dado de baja.");
  }
  const abierto = await borradorAbierto("SEGUIMIENTO", clienteId);
  if (abierto) {
    return abierto;
  }
  return crearBorrador({
    evento: "SEGUIMIENTO",
    origen: { tipo: "CLIENTE", id: clienteId },
    destinatario: destinatarioDeCliente(cliente),
    datos: {},
    vendedorId: contextoDatos().usuarioId,
  });
}

async function obtenerAviso(id: string): Promise<AvisoWhatsapp> {
  const aviso = await repoAvisos.obtener(id);
  if (!aviso) {
    throw new ErrorDeNegocio(MENSAJE_AVISO_NO_ENCONTRADO);
  }
  return aviso;
}

async function obtenerBorrador(id: string): Promise<AvisoWhatsapp> {
  const aviso = await obtenerAviso(id);
  if (aviso.estado !== "BORRADOR") {
    throw new ErrorDeNegocio("Solo se cambia un aviso por enviar.");
  }
  return aviso;
}

/** Cambia el texto de un borrador. */
export async function editarAviso(id: string, cuerpo: string): Promise<AvisoWhatsapp> {
  await obtenerBorrador(id);
  if (cuerpo.trim() === "") {
    throw new ErrorDeNegocio("Escribe el texto del aviso.");
  }
  return repoAvisos.actualizar(id, { cuerpo: cuerpo.trim() });
}

/** Descarta un borrador: queda en el historial. */
export async function descartarAviso(id: string): Promise<AvisoWhatsapp> {
  await obtenerBorrador(id);
  return repoAvisos.actualizar(id, { estado: "DESCARTADO" });
}

/**
 * Envía un borrador por WhatsApp (simulado) con la sucursal y el origen del
 * documento. Si el mensaje queda fallido, el aviso sigue en borrador y se
 * informa el motivo. Un aviso enviado ya cuenta como contacto con el cliente:
 * no se escribe un contacto aparte.
 */
export async function enviarAviso(id: string): Promise<AvisoWhatsapp> {
  const aviso = await obtenerAviso(id);
  const motivo = motivoSinEnvio(aviso);
  if (motivo !== null) {
    throw new ErrorDeNegocio(motivo);
  }
  if (contextoDatos().sucursalActivaId !== aviso.sucursalId) {
    throw new ErrorDeNegocio("Cambia a la sucursal del aviso para enviarlo.");
  }
  const etiqueta = `${ETIQUETA_EVENTO_DE_AVISO[aviso.evento]}${
    aviso.origen.folio ? ` ${aviso.origen.folio}` : ""
  }`;
  const mensaje = await enviarMensaje({
    canal: "WHATSAPP",
    destinatario: { nombre: aviso.destinatario, contacto: aviso.telefono },
    cuerpo: aviso.cuerpo,
    origen: { modulo: "ventas", id: aviso.origen.id, etiqueta },
    automatico: false,
    sucursalId: aviso.sucursalId,
  });
  if (mensaje.estado === "FALLIDO") {
    throw new ErrorDeNegocio(mensaje.motivoFalla ?? "No se pudo enviar el aviso.");
  }
  const enviado = await repoAvisos.actualizar(id, {
    estado: "ENVIADO",
    mensajeId: mensaje.id,
    enviadoEn: mensaje.enviadoEn,
  });
  await registrarEvento({
    accion: "ESTADO",
    coleccion: repoAvisos.coleccion,
    etiqueta: "Avisos por WhatsApp",
    entidadId: id,
    descripcion: `Aviso de ${etiqueta} enviado a ${aviso.destinatario}`,
  });
  return enviado;
}

/* ------------------------------------------------------------------ plantillas */

/** Guarda el texto de una plantilla; rechaza las variables que no son de su evento. */
export async function guardarPlantilla(
  id: string,
  cuerpo: string,
): Promise<PlantillaDeAviso> {
  const plantilla = await repoPlantillasDeAviso.obtener(id);
  if (!plantilla) {
    throw new ErrorDeNegocio("No se encontró la plantilla.");
  }
  if (cuerpo.trim() === "") {
    throw new ErrorDeNegocio("Escribe el texto de la plantilla.");
  }
  const ajenas = variablesNoPermitidas(plantilla.evento, cuerpo);
  if (ajenas.length > 0) {
    throw new ErrorDeNegocio(
      `Esta plantilla no admite ${ajenas.map((nombre) => `{{${nombre}}}`).join(", ")}.`,
    );
  }
  return repoPlantillasDeAviso.actualizar(id, { cuerpo: cuerpo.trim() });
}

/* ------------------------------------------------------------------ agenda */

/** Marca una actividad de la agenda como hecha hoy por el usuario; no repite la marca. */
export async function marcarActividadHecha(clave: string): Promise<ActividadHecha> {
  const { hoy, usuarioId } = contextoDatos();
  const existente = (await repoActividadesHechas.listarTodas()).find(
    (hecha) =>
      hecha.clave === clave && hecha.fecha === hoy && hecha.usuarioId === usuarioId,
  );
  return existente ?? repoActividadesHechas.crear({ clave, fecha: hoy, usuarioId });
}
