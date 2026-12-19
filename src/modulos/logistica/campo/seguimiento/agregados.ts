import type { EventoTimeline, TonoChip } from "@/components/shared";
import type { Pedido } from "@/modulos/ventas";
import type { MensajeEnviado } from "@/nucleo/mensajeria";

import { etaVigente } from "../../dominio/monitor";
import {
  ETIQUETA_ESTADO_PARADA,
  TONO_ESTADO_PARADA,
  type EstadoParada,
  type HoraDelDia,
  type RutaDeReparto,
  type UnidadDeReparto,
} from "../../dominio/tipos";
import { llegadasPlaneadasDe, ubicacionDeSucursalSiExiste } from "../../datos/ubicacion";
import {
  ETIQUETA_MOMENTO_DE_AVISO,
  MOMENTOS_DE_AVISO,
  estadoDeAviso,
  type EstadoDeAvisoAlCliente,
  type MomentoDeAviso,
} from "../dominio/avisos";

/*
 * Tabla, resumen y línea de tiempo del seguimiento al cliente (paso 8 del
 * sub-plan 11b): puros, sin leer repositorios.
 */

type MensajeDeAviso = Pick<MensajeEnviado, "id" | "origen" | "estado" | "enviadoEn">;

export interface FilaDeSeguimiento {
  /** `<ruta>:<parada>` */
  clave: string;
  rutaId: string;
  paradaId: string;
  /** El número de la parada en su ruta. */
  orden: number;
  folioRuta: string;
  unidad: string;
  clienteId: string;
  cliente: string;
  pedidoId?: string;
  pedido?: string;
  estado: EstadoParada;
  etiqueta: string;
  tono: TonoChip;
  /** Pendiente: la hora estimada; resuelta o en el lugar: la de llegada. */
  hora?: HoraDelDia;
  avisos: Record<MomentoDeAviso, EstadoDeAvisoAlCliente>;
  salidaReal?: HoraDelDia;
  llegadaReal?: HoraDelDia;
  motivoDeCierre?: string;
}

/** Las llegadas planeadas de la ruta; vacías si su sucursal no tiene ubicación. */
function llegadasSiHay(ruta: RutaDeReparto): HoraDelDia[] {
  return ubicacionDeSucursalSiExiste(ruta.sucursalId) ? llegadasPlaneadasDe(ruta) : [];
}

/** Una fila por parada con pedido de las rutas de reparto no canceladas. */
export function filasDeSeguimiento(entrada: {
  rutas: readonly RutaDeReparto[];
  unidades: readonly Pick<UnidadDeReparto, "id" | "clave">[];
  nombreDeCliente: (clienteId: string) => string;
  pedidos: readonly Pick<Pedido, "id" | "folio">[];
  mensajes: readonly MensajeDeAviso[];
}): FilaDeSeguimiento[] {
  const filas: FilaDeSeguimiento[] = [];
  for (const ruta of entrada.rutas) {
    if (ruta.tipo !== "REPARTO" || ruta.estado === "CANCELADA") continue;
    const unidad = entrada.unidades.find((u) => u.id === ruta.unidadId)?.clave ?? "—";
    const etas = etaVigente(ruta, llegadasSiHay(ruta));
    for (const parada of ruta.paradas) {
      if (!parada.pedidoId) continue;
      const pedido = entrada.pedidos.find((p) => p.id === parada.pedidoId);
      const hora = parada.estado === "PENDIENTE" ? etas[parada.id] : parada.llegadaReal;
      filas.push({
        clave: `${ruta.id}:${parada.id}`,
        rutaId: ruta.id,
        paradaId: parada.id,
        orden: parada.orden,
        folioRuta: ruta.folio,
        unidad,
        clienteId: parada.clienteId,
        cliente: entrada.nombreDeCliente(parada.clienteId),
        pedidoId: parada.pedidoId,
        ...(pedido ? { pedido: pedido.folio } : {}),
        estado: parada.estado,
        etiqueta: ETIQUETA_ESTADO_PARADA[parada.estado],
        tono: TONO_ESTADO_PARADA[parada.estado],
        ...(hora ? { hora } : {}),
        avisos: {
          SURTIENDO: estadoDeAviso(entrada.mensajes, ruta.id, parada.id, "SURTIENDO"),
          SALIO: estadoDeAviso(entrada.mensajes, ruta.id, parada.id, "SALIO"),
          ENTREGADO: estadoDeAviso(entrada.mensajes, ruta.id, parada.id, "ENTREGADO"),
        },
        ...(ruta.salidaReal ? { salidaReal: ruta.salidaReal } : {}),
        ...(parada.llegadaReal ? { llegadaReal: parada.llegadaReal } : {}),
        ...(parada.motivoDeCierre ? { motivoDeCierre: parada.motivoDeCierre } : {}),
      });
    }
  }
  return filas;
}

export interface ResumenDeSeguimiento {
  entregas: number;
  entregadas: number;
  /** Con al menos un aviso enviado. */
  avisadas: number;
  /** Con al menos un aviso cuyo último intento falló. */
  conAvisoFallido: number;
}

export function resumenDeSeguimiento(
  filas: readonly Pick<FilaDeSeguimiento, "estado" | "avisos">[],
): ResumenDeSeguimiento {
  const estados = (fila: Pick<FilaDeSeguimiento, "avisos">) =>
    MOMENTOS_DE_AVISO.map((m) => fila.avisos[m]);
  return {
    entregas: filas.length,
    entregadas: filas.filter((f) => f.estado === "ENTREGADA").length,
    avisadas: filas.filter((f) => estados(f).includes("ENVIADO")).length,
    conAvisoFallido: filas.filter((f) => estados(f).includes("FALLIDO")).length,
  };
}

/**
 * La línea de tiempo del seguimiento que ve el cliente: los avisos enviados,
 * la salida, la llegada y el resultado de su entrega.
 */
export function lineaDeTiempo(
  fila: FilaDeSeguimiento,
  factura?: string,
): EventoTimeline[] {
  const eventos: EventoTimeline[] = [];
  if (fila.avisos.SURTIENDO === "ENVIADO") {
    eventos.push({
      id: "surtiendo",
      titulo: "Pedido recibido",
      detalle: "Lo estamos surtiendo.",
      tono: "azul",
    });
  }
  if (fila.salidaReal) {
    eventos.push({
      id: "salio",
      titulo: `${ETIQUETA_MOMENTO_DE_AVISO.SALIO} en la unidad ${fila.unidad}`,
      detalle: `Salió a las ${fila.salidaReal}.`,
      tono: "morado",
    });
  }
  if (fila.estado === "PENDIENTE" && fila.hora) {
    eventos.push({
      id: "eta",
      titulo: "En camino",
      detalle: `Llega aproximadamente a las ${fila.hora}.`,
      tono: "neutro",
    });
  }
  if (fila.llegadaReal) {
    eventos.push({
      id: "llego",
      titulo: "La unidad llegó",
      detalle: `A las ${fila.llegadaReal}.`,
      tono: "azul",
    });
  }
  if (fila.estado === "ENTREGADA") {
    eventos.push({
      id: "entregado",
      titulo: "Entregado y firmado",
      detalle: factura ? `Factura ${factura}.` : "La factura llegará por separado.",
      tono: "verde",
    });
  }
  if (fila.estado === "NO_ENTREGADA") {
    eventos.push({
      id: "no-entregado",
      titulo: "No se entregó",
      detalle: fila.motivoDeCierre ?? "Sin motivo.",
      tono: "rojo",
    });
  }
  return eventos;
}
