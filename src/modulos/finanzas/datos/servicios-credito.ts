import { repoClientes } from "@/modulos/catalogos";
import {
  autorizacionVigente,
  repoAutorizaciones,
  solicitarAutorizacion,
} from "@/nucleo/autorizaciones";
import { contextoDatos } from "@/nucleo/datos/contexto";
import { formatFecha, formatMoneda } from "@/nucleo/formato";
import { enviarMensaje, renderPlantilla, type MensajeEnviado } from "@/nucleo/mensajeria";
import { solucionPrendida } from "@/nucleo/modulos/solucion-prendida";
import { repoEmpresas } from "@/nucleo/sesion/repositorios";
import { ErrorDeNegocio } from "@/nucleo/tipos";

import { canalSegunContacto, contactoSegunCanal } from "../dominio/cobranza";
import {
  TIPO_EXCEPCION_DE_CREDITO,
  evaluarVentaACredito,
  margenAutorizado,
  resumenDeCredito,
  rutaDeEstadoDeCuenta,
  usoDeLinea,
  type ResumenDeCredito,
} from "../dominio/credito";
import { repoCuentasPorCobrar } from "./repositorios";
import { repoLineasDeCredito } from "./repositorios-credito";

/*
 * Candado de crédito en ventas y resumen del cliente (decisiones 16 a 18 del
 * sub-plan 09 del catálogo 88; diseño propio, por validar con Allan). Lo
 * llaman las ventas por el índice de finanzas; solo actúa con la solución
 * «Crédito y estado de cuenta» prendida.
 */

/** Permiso del único paso de la excepción de crédito. */
export const PERMISO_AUTORIZAR_CREDITO = "finanzas.credito.autorizar";

const PLANTILLA_ESTADO =
  "Hola {{nombre}}, este es tu estado de cuenta con {{empresa}} al {{fecha}}: saldo actual {{saldo}}, vencido {{vencido}}{{proximo}}. Cualquier duda, responde este mensaje.";
const ASUNTO_ESTADO = "Tu estado de cuenta al {{fecha}}";

/**
 * El candado de crédito de una venta. Sin la solución prendida, sin cliente,
 * de contado (`diasCredito` en cero) o sin línea, no hace nada. Si la venta
 * cabe en lo disponible más el margen de una excepción vigente, pasa. Si no,
 * pide la autorización `finanzas.excepcion-de-credito` por el exceso total
 * sobre el límite y lanza `ErrorDeNegocio` con su folio; con una ya
 * pendiente no pide otra y avisa que espera.
 */
export async function exigirCreditoDeVenta(entrada: {
  clienteId: string;
  total: number;
}): Promise<void> {
  if (!(await solucionPrendida("credito-y-estado-de-cuenta"))) return;
  const cliente = await repoClientes.obtener(entrada.clienteId);
  if (!cliente || cliente.diasCredito <= 0) return;
  const linea = (await repoLineasDeCredito.listarTodas()).find(
    (l) => l.clienteId === cliente.id,
  );
  if (!linea) return;

  const [cuentas, autorizaciones] = await Promise.all([
    repoCuentasPorCobrar.listarTodas(),
    repoAutorizaciones.listarTodas(),
  ]);
  const { hoy } = contextoDatos();
  const usado = usoDeLinea(cuentas, cliente.id, hoy);
  const evaluacion = evaluarVentaACredito(
    linea,
    usado,
    entrada.total,
    margenAutorizado(autorizaciones, cliente.id, hoy),
  );
  if (evaluacion.permitido) return;

  const vigente = autorizacionVigente(
    TIPO_EXCEPCION_DE_CREDITO,
    cliente.id,
    autorizaciones,
  );
  if (vigente?.estado === "PENDIENTE") {
    throw new ErrorDeNegocio(
      `La venta rebasa la línea de crédito de ${cliente.nombre}. Ya hay una excepción pendiente (${vigente.folio}): espera a que Finanzas la resuelva.`,
    );
  }
  const exceso = evaluarVentaACredito(linea, usado, entrada.total, 0).excedente;
  const suspendida = linea.estado === "SUSPENDIDA";
  const autorizacion = await solicitarAutorizacion({
    tipo: TIPO_EXCEPCION_DE_CREDITO,
    titulo: `Excepción de crédito: ${cliente.nombre}`,
    detalle: suspendida
      ? `Venta a crédito de ${formatMoneda(entrada.total)} con la línea suspendida.`
      : `Venta a crédito de ${formatMoneda(entrada.total)} con ${formatMoneda(evaluacion.disponible)} disponibles de una línea de ${formatMoneda(linea.limite)}.`,
    importe: exceso,
    motivo: `La venta rebasa la línea por ${formatMoneda(exceso)}.`,
    origen: {
      id: cliente.id,
      ruta: rutaDeEstadoDeCuenta(cliente.id),
      etiqueta: cliente.nombre,
    },
    pasos: [{ permiso: PERMISO_AUTORIZAR_CREDITO, etiqueta: "Finanzas" }],
  });
  throw new ErrorDeNegocio(
    `La venta rebasa la línea de crédito de ${cliente.nombre} por ${formatMoneda(exceso)}. Se pidió la autorización ${autorizacion.folio} a Finanzas; vuelve a intentarlo cuando la autoricen.`,
  );
}

/** Línea, medidor, saldo y vencido del cliente; sin línea, solo su cartera. */
export async function resumenDeCreditoDeCliente(
  clienteId: string,
): Promise<ResumenDeCredito> {
  const [lineas, cuentas] = await Promise.all([
    repoLineasDeCredito.listarTodas(),
    repoCuentasPorCobrar.listarTodas(),
  ]);
  return resumenDeCredito(
    lineas.find((linea) => linea.clienteId === clienteId),
    cuentas,
    clienteId,
    contextoDatos().hoy,
  );
}

/**
 * Envía el estado de cuenta por la mensajería (simulada): WhatsApp, o correo
 * si el cliente no tiene teléfono; sin ninguno de los dos, el mensaje queda
 * fallido con su motivo.
 */
export async function enviarEstadoDeCuenta(clienteId: string): Promise<MensajeEnviado> {
  const cliente = await repoClientes.obtener(clienteId);
  if (!cliente) {
    throw new ErrorDeNegocio("No se encontró el cliente.");
  }
  const [resumen, empresas] = await Promise.all([
    resumenDeCreditoDeCliente(clienteId),
    repoEmpresas.listarTodas(),
  ]);
  const empresa = empresas.find((e) => e.activa) ?? empresas[0];
  const canal = canalSegunContacto("WHATSAPP", cliente);
  const contacto = contactoSegunCanal(canal, cliente);
  const valores = {
    nombre: cliente.contacto ?? cliente.nombre,
    empresa: empresa?.razonSocial ?? "nosotros",
    fecha: formatFecha(contextoDatos().hoy),
    saldo: formatMoneda(resumen.saldo),
    vencido: formatMoneda(resumen.vencido),
    proximo: resumen.proximoVencimiento
      ? ` y tu próximo vencimiento es el ${formatFecha(resumen.proximoVencimiento)}`
      : "",
  };
  return enviarMensaje({
    canal,
    destinatario: { nombre: cliente.nombre, ...(contacto ? { contacto } : {}) },
    ...(canal === "CORREO"
      ? { asunto: renderPlantilla(ASUNTO_ESTADO, valores).texto }
      : {}),
    cuerpo: renderPlantilla(PLANTILLA_ESTADO, valores).texto,
    origen: {
      modulo: "finanzas",
      id: cliente.id,
      etiqueta: `Estado de cuenta de ${cliente.nombre}`,
    },
    automatico: false,
  });
}
