import { pedidoAbierto, repoOrdenesCompra, type OrdenCompra } from "@/modulos/compras";
import { contextoDatos } from "@/nucleo/datos/contexto";
import { anioDe } from "@/nucleo/fechas";
import { siguienteFolio } from "@/nucleo/folios";
import { solucionPrendida } from "@/nucleo/modulos/solucion-prendida";
import { ErrorDeNegocio, type FechaISO } from "@/nucleo/tipos";

import { normalizarContenedor, validarEmbarque } from "../dominio/embarques";
import {
  PREFIJO_FOLIO_EMBARQUE,
  TEXTO_AL_ENTRAR,
  siguienteEstado,
} from "../dominio/estados";
import { estadoDeExpediente } from "../dominio/expedientes";
import type { Contenedor, Embarque, EventoDeEmbarque } from "../dominio/tipos";
import { repoEmbarques, repoExpedientes } from "./repositorios";
import {
  avisarAlSeguimiento,
  motivoSinAviso,
  type ResultadoDeAviso,
} from "./seguimiento";

/*
 * Servicios de embarques (decisiones 2 a 7 del sub-plan 15). No consultan
 * permisos: los aplican las pantallas, como en los servicios de 06 y 10.
 */

/** Lo que se captura de un embarque: alta y edición. */
export interface EntradaEmbarque {
  proveedor: string;
  mercancia: string;
  naviera: string;
  booking: string;
  bl: string;
  puertoOrigen: string;
  puertoDestino: string;
  etd: FechaISO;
  eta: FechaISO;
  contenedores: Contenedor[];
  ordenCompraId?: string;
}

export interface ResultadoDeAvance {
  embarque: Embarque;
  /** Solo si el embarque trae orden y su nuevo estado avisa al pedido. */
  aviso?: ResultadoDeAviso;
}

/** La entrada validada y con los textos limpios. */
function entradaLimpia(entrada: EntradaEmbarque): EntradaEmbarque {
  const limpia: EntradaEmbarque = {
    ...entrada,
    proveedor: entrada.proveedor.trim(),
    mercancia: entrada.mercancia.trim(),
    booking: entrada.booking.trim(),
    bl: entrada.bl.trim(),
    ordenCompraId: entrada.ordenCompraId || undefined,
    contenedores: entrada.contenedores.map((c) => ({
      numero: normalizarContenedor(c.numero),
      tipo: c.tipo,
    })),
  };
  const error = validarEmbarque(limpia);
  if (error) {
    throw new ErrorDeNegocio(error.motivo);
  }
  return limpia;
}

/** La orden a ligar: debe existir y seguir abierta. Se lee de todas las sucursales. */
async function ordenParaLigar(ordenId: string): Promise<OrdenCompra> {
  const orden = (await repoOrdenesCompra.listarTodas()).find((o) => o.id === ordenId);
  if (!orden) {
    throw new ErrorDeNegocio("No se encontró la orden de compra que quieres ligar.");
  }
  if (!pedidoAbierto(orden)) {
    throw new ErrorDeNegocio(
      `La orden ${orden.folio} ya no está abierta: no se le liga un embarque.`,
    );
  }
  return orden;
}

async function embarqueExistente(id: string): Promise<Embarque> {
  const embarque = await repoEmbarques.obtener(id);
  if (!embarque) {
    throw new ErrorDeNegocio(
      "No se encontró el embarque. Puede que sea de otra sucursal.",
    );
  }
  return embarque;
}

function evento(estado: Embarque["estado"], texto: string): EventoDeEmbarque {
  const { ahora, usuarioId } = contextoDatos();
  return { momento: ahora, estado, texto, usuarioId };
}

/** Alta en fabricación con folio `SHP-AAAA-NNNN`; con orden ligada, toma la sucursal de la orden. */
export async function crearEmbarque(entrada: EntradaEmbarque): Promise<Embarque> {
  const limpia = entradaLimpia(entrada);
  const orden = limpia.ordenCompraId
    ? await ordenParaLigar(limpia.ordenCompraId)
    : undefined;
  const { hoy } = contextoDatos();
  const existentes = (await repoEmbarques.listarTodas()).map((e) => e.referencia);
  return repoEmbarques.crear({
    ...limpia,
    ...(orden ? { sucursalId: orden.sucursalId } : {}),
    referencia: siguienteFolio(PREFIJO_FOLIO_EMBARQUE, existentes, anioDe(hoy)),
    estado: "FABRICACION",
    estadoDesde: hoy,
    bitacora: [evento("FABRICACION", TEXTO_AL_ENTRAR.FABRICACION)],
  });
}

/** Cambia los datos de captura; no toca estado ni referencia y no edita un cerrado. */
export async function editarEmbarque(
  id: string,
  entrada: EntradaEmbarque,
): Promise<Embarque> {
  const embarque = await embarqueExistente(id);
  if (embarque.estado === "CERRADO") {
    throw new ErrorDeNegocio(
      `El embarque ${embarque.referencia} está cerrado: no se edita.`,
    );
  }
  const limpia = entradaLimpia(entrada);
  if (limpia.ordenCompraId && limpia.ordenCompraId !== embarque.ordenCompraId) {
    const orden = await ordenParaLigar(limpia.ordenCompraId);
    if (orden.sucursalId !== embarque.sucursalId) {
      throw new ErrorDeNegocio(
        `La orden ${orden.folio} es de otra sucursal: solo se liga una orden de la sucursal del embarque.`,
      );
    }
  }
  return repoEmbarques.actualizar(id, limpia);
}

/**
 * Regla de la decisión 7: con expedientes aduanales prendida, de aduana a
 * terrestre exige el expediente liberado.
 */
async function exigirExpedienteLiberado(embarque: Embarque): Promise<void> {
  if (!(await solucionPrendida("expedientes-aduanales"))) return;
  const expediente = (await repoExpedientes.listarTodas()).find(
    (x) => x.embarqueId === embarque.id,
  );
  if (!expediente) {
    throw new ErrorDeNegocio(
      `Abre el expediente aduanal de ${embarque.referencia} y libéralo antes de pasar a Terrestre.`,
    );
  }
  if (estadoDeExpediente(expediente) !== "LIBERADO") {
    throw new ErrorDeNegocio(
      `Libera el expediente ${expediente.referencia} antes de pasar ${embarque.referencia} a Terrestre.`,
    );
  }
}

/**
 * Lleva el embarque al estado siguiente con su evento de bitácora y, si trae
 * orden y el nuevo estado avisa al pedido, avisa al seguimiento. El aviso
 * nunca revierte el cambio: su resultado va en la respuesta.
 */
export async function avanzarEmbarque(id: string): Promise<ResultadoDeAvance> {
  const embarque = await embarqueExistente(id);
  const siguiente = siguienteEstado(embarque.estado);
  if (siguiente === undefined) {
    throw new ErrorDeNegocio(
      `El embarque ${embarque.referencia} ya está cerrado: no avanza más.`,
    );
  }
  if (embarque.estado === "EN_ADUANA") {
    await exigirExpedienteLiberado(embarque);
  }
  const avanzado = await repoEmbarques.actualizar(id, {
    estado: siguiente,
    estadoDesde: contextoDatos().hoy,
    bitacora: [...embarque.bitacora, evento(siguiente, TEXTO_AL_ENTRAR[siguiente])],
  });
  return motivoSinAviso(avanzado) === null
    ? { embarque: avanzado, aviso: await avisarAlSeguimiento(avanzado) }
    : { embarque: avanzado };
}
