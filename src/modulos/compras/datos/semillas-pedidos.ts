import { sumarDias } from "@/nucleo/fechas";
import { crearPrng, semillaDeTexto } from "@/nucleo/prng";
import type { FechaISO, MomentoISO } from "@/nucleo/tipos";

import { estadoDeOrden } from "../dominio/compras";
import {
  ETAPAS_DE_PEDIDO,
  ETIQUETA_ETAPA_PEDIDO,
  type EtapaDePedido,
  type EventoDePedido,
  type FuenteDeAviso,
  type SeguimientoDePedido,
} from "../dominio/pedidos";
import type { OrdenCompra } from "../dominio/tipos";
import { semillaOrdenesCompra, semillaRecepciones } from "./semillas";

/*
 * Seguimientos sembrados (decisión 21 del sub-plan 10b): uno por cada orden
 * no cancelada. Las recibidas, entregadas y comprometidas a la fecha de la
 * orden más el plazo del perfil de su proveedor (de 7 a 20 días), así que
 * salen puntuales. Las abiertas, comprometidas a su fecha de entrega, con
 * etapa, fuente y bitácora variadas. No toca las semillas de órdenes.
 */

const PLAZO_MINIMO = 7;
const PLAZO_MAXIMO = 20;
const FUENTES_SEMBRADAS: readonly FuenteDeAviso[] = [
  "CORREO_PROVEEDOR",
  "WHATSAPP_PROVEEDOR",
  "API_PAQUETERIA",
];
const TRANSPORTISTAS: readonly string[] = [
  "Paquetexpress",
  "Estafeta",
  "Castores",
  "Tres Guerras",
];
/** Hasta dónde llega una orden abierta sembrada: la entrega la confirma la recepción. */
const ETAPAS_ABIERTAS: readonly EtapaDePedido[] = ETAPAS_DE_PEDIDO.slice(0, 5);

function momento(fecha: FechaISO, hora: string): MomentoISO {
  return `${fecha}T${hora}:00`;
}

function menorFecha(a: FechaISO, b: FechaISO): FechaISO {
  return a < b ? a : b;
}

/** Plazo y fuente de cada proveedor, calculados de su id. */
function perfilDe(proveedorId: string): { plazo: number; fuente: FuenteDeAviso } {
  const semilla = semillaDeTexto(proveedorId);
  return {
    plazo: PLAZO_MINIMO + (semilla % (PLAZO_MAXIMO - PLAZO_MINIMO + 1)),
    fuente: FUENTES_SEMBRADAS[semilla % FUENTES_SEMBRADAS.length],
  };
}

function datosRecibida(
  orden: OrdenCompra,
  recibidaEl: FechaISO,
): Omit<SeguimientoDePedido, "id" | "sucursalId" | "creadoEn" | "actualizadoEn"> {
  const { plazo, fuente } = perfilDe(orden.proveedorId);
  const fechaComprometida = sumarDias(orden.fecha, plazo);
  return {
    ordenId: orden.id,
    etapa: "ENTREGADO",
    eta: recibidaEl,
    fechaComprometida,
    fuente,
    bitacora: [
      {
        momento: momento(orden.fecha, "12:30"),
        fuente,
        texto: "El proveedor confirmó el pedido.",
        etapa: "CONFIRMADO",
        eta: fechaComprometida,
      },
      {
        momento: momento(recibidaEl, "09:15"),
        fuente,
        texto: "Entregado en el almacén.",
        etapa: "ENTREGADO",
        eta: recibidaEl,
      },
    ],
  };
}

function datosAbierta(
  orden: OrdenCompra,
  hoy: FechaISO,
): Omit<SeguimientoDePedido, "id" | "sucursalId" | "creadoEn" | "actualizadoEn"> {
  const prng = crearPrng(semillaDeTexto(`seguimiento|${orden.id}`));
  const fechaComprometida =
    orden.fechaEntrega ?? sumarDias(orden.fecha, perfilDe(orden.proveedorId).plazo);
  const vencida = fechaComprometida < hoy;
  // Las vencidas siguen en camino: su ETA ya pasó la comprometida.
  const eta = vencida ? sumarDias(hoy, prng.entero(1, 6)) : fechaComprometida;
  const entradas = prng.entero(1, 3);
  const etapaFinal = prng.entero(entradas - 1, ETAPAS_ABIERTAS.length - 1);
  const ayer = sumarDias(hoy, -1);
  const bitacora: EventoDePedido[] = [];
  for (let i = 0; i < entradas; i++) {
    const etapa = ETAPAS_ABIERTAS[etapaFinal - (entradas - 1 - i)];
    const fecha = menorFecha(sumarDias(orden.fecha, 1 + i * 3), ayer);
    const ultima = i === entradas - 1;
    bitacora.push({
      momento: momento(fecha, `1${i}:${String(prng.entero(0, 59)).padStart(2, "0")}`),
      fuente: prng.elegir(FUENTES_SEMBRADAS),
      texto: `${ETIQUETA_ETAPA_PEDIDO[etapa]}${ultima && vencida ? ": el proveedor avisa un retraso." : "."}`,
      etapa,
      eta: ultima ? eta : fechaComprometida,
    });
  }
  const etapa = ETAPAS_ABIERTAS[etapaFinal];
  return {
    ordenId: orden.id,
    etapa,
    eta,
    fechaComprometida,
    fuente: bitacora[bitacora.length - 1].fuente,
    ...(ETAPAS_DE_PEDIDO.indexOf(etapa) >= ETAPAS_DE_PEDIDO.indexOf("EN_TRANSITO")
      ? { transportista: prng.elegir(TRANSPORTISTAS) }
      : {}),
    bitacora,
  };
}

/** Un seguimiento por cada orden no cancelada sembrada; determinista por `hoy`. */
export function semillaSeguimientos(hoy: FechaISO): SeguimientoDePedido[] {
  const recepciones = semillaRecepciones(hoy);
  return semillaOrdenesCompra(hoy)
    .filter((orden) => !orden.cancelada)
    .map((orden, i): SeguimientoDePedido => {
      const recibidaEl = recepciones
        .filter((r) => r.ordenId === orden.id)
        .map((r) => r.fecha)
        .sort()
        .at(-1);
      const datos =
        estadoDeOrden(orden) === "RECIBIDA"
          ? datosRecibida(orden, recibidaEl ?? orden.fecha)
          : datosAbierta(orden, hoy);
      return {
        id: `seg-${String(i + 1).padStart(4, "0")}`,
        ...datos,
        sucursalId: orden.sucursalId,
        creadoEn: orden.creadoEn,
        actualizadoEn: datos.bitacora[datos.bitacora.length - 1].momento,
      };
    });
}
