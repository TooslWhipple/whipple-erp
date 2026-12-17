import { repoClientes } from "@/modulos/catalogos";
import { rutaDeEstadoDeCuenta } from "@/modulos/finanzas";
import { repoPedidos } from "@/modulos/ventas";
import { enviarMensaje, repoMensajes, type MensajeEnviado } from "@/nucleo/mensajeria";
import { ErrorDeNegocio } from "@/nucleo/tipos";

import { etaVigente } from "../../dominio/monitor";
import type { ParadaDeRuta, RutaDeReparto } from "../../dominio/tipos";
import { repoRutas, repoUnidadesDeReparto } from "../../datos/repositorios";
import { llegadasPlaneadasDe } from "../../datos/ubicacion";
import {
  armarAviso,
  idDeOrigenDeAviso,
  mensajesDeAviso,
  paradasPorAvisar,
  urlDeSeguimiento,
  type DatosDeAviso,
  type MomentoDeAviso,
} from "../dominio/avisos";

/*
 * Aviso al cliente por WhatsApp (decisiones 5 y 6 del sub-plan 11b). Se envía
 * con `enviarMensaje` del núcleo: es una simulación y el mensaje queda en
 * `repoMensajes`, ligado a la parada y al momento por su origen. Cada momento
 * se envía una sola vez por parada; un cliente sin teléfono deja el mensaje
 * `FALLIDO` con su motivo.
 */

async function rutaDeReparto(rutaId: string): Promise<RutaDeReparto> {
  const ruta = (await repoRutas.listarTodas()).find((r) => r.id === rutaId);
  if (!ruta) {
    throw new ErrorDeNegocio(
      "No se encontró la ruta. Puede que alguien la haya eliminado.",
    );
  }
  if (ruta.tipo !== "REPARTO") {
    throw new ErrorDeNegocio("Solo se avisa al cliente en las rutas de reparto.");
  }
  if (ruta.estado === "CANCELADA") {
    throw new ErrorDeNegocio("La ruta está cancelada: no se avisa al cliente.");
  }
  return ruta;
}

/** El aviso ya enviado de ese momento, si lo hay: no se envía dos veces. */
async function avisoYaEnviado(
  rutaId: string,
  paradaId: string,
  momento: MomentoDeAviso,
): Promise<MensajeEnviado | undefined> {
  return mensajesDeAviso(await repoMensajes.listarTodas(), rutaId, paradaId, momento)
    .filter((m) => m.estado === "ENVIADO")
    .at(-1);
}

async function datosDeAviso(
  ruta: RutaDeReparto,
  parada: ParadaDeRuta,
  momento: MomentoDeAviso,
  factura: string | undefined,
): Promise<{ datos: DatosDeAviso; nombre: string; telefono?: string }> {
  const cliente = await repoClientes.obtener(parada.clienteId);
  if (!cliente) {
    throw new ErrorDeNegocio(
      "La parada no tiene un cliente registrado: no se le puede avisar.",
    );
  }
  const pedido = parada.pedidoId
    ? (await repoPedidos.listarTodas()).find((p) => p.id === parada.pedidoId)
    : undefined;
  const unidad = ruta.unidadId
    ? (await repoUnidadesDeReparto.listarTodas()).find((u) => u.id === ruta.unidadId)
    : undefined;
  const datos: DatosDeAviso = {
    cliente: cliente.nombre,
    pedido: pedido?.folio,
    unidad: unidad?.clave,
    factura,
  };
  if (momento === "SALIO") {
    datos.eta = etaVigente(ruta, llegadasPlaneadasDe(ruta))[parada.id];
    datos.liga = urlDeSeguimiento(ruta.id, parada.id);
  }
  if (momento === "ENTREGADO") {
    datos.liga = rutaDeEstadoDeCuenta(cliente.id);
  }
  return {
    datos,
    nombre: cliente.nombre,
    ...(cliente.telefono ? { telefono: cliente.telefono } : {}),
  };
}

/**
 * Avisa al cliente de una parada en un momento del pedido. Si ese momento ya
 * tiene un mensaje enviado, lo devuelve sin enviar otro.
 */
export async function avisarAlCliente(
  rutaId: string,
  paradaId: string,
  momento: MomentoDeAviso,
  opciones: { automatico?: boolean; factura?: string } = {},
): Promise<MensajeEnviado> {
  const ruta = await rutaDeReparto(rutaId);
  const parada = ruta.paradas.find((p) => p.id === paradaId);
  if (!parada) {
    throw new ErrorDeNegocio("La parada no pertenece a la ruta.");
  }
  const enviado = await avisoYaEnviado(ruta.id, parada.id, momento);
  if (enviado) return enviado;

  const { datos, nombre, telefono } = await datosDeAviso(
    ruta,
    parada,
    momento,
    opciones.factura,
  );
  return enviarMensaje({
    canal: "WHATSAPP",
    destinatario: { nombre, ...(telefono ? { contacto: telefono } : {}) },
    cuerpo: armarAviso(momento, datos).texto,
    origen: {
      modulo: "logistica",
      id: idDeOrigenDeAviso(ruta.id, parada.id, momento),
      etiqueta: `Entrega ${ruta.folio}`,
    },
    automatico: opciones.automatico ?? false,
    sucursalId: ruta.sucursalId,
  });
}

/**
 * Avisa a todas las paradas con pedido de la ruta, una tras otra (a mano: lo
 * automático lo envía la app del operador). Surtiendo y salió van a las que
 * siguen sin resolverse; entregado, a las entregadas.
 */
export async function avisarRuta(
  rutaId: string,
  momento: MomentoDeAviso,
): Promise<MensajeEnviado[]> {
  const ruta = await rutaDeReparto(rutaId);
  const mensajes: MensajeEnviado[] = [];
  for (const parada of paradasPorAvisar(ruta, momento)) {
    mensajes.push(await avisarAlCliente(ruta.id, parada.id, momento));
  }
  return mensajes;
}
