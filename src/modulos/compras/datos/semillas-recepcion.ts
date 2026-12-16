import { redondearCentavos } from "@/nucleo/dinero";
import { sumarDias } from "@/nucleo/fechas";
import { crearPrng, semillaDeTexto } from "@/nucleo/prng";
import type { FechaISO, MomentoISO } from "@/nucleo/tipos";

import { pendientePorRecibir } from "../dominio/compras";
import {
  CONCEPTOS_DE_GASTO,
  costeoDeRecepcion,
  type GastoDeCosteo,
} from "../dominio/costeo";
import type { LlegadaDeOrden } from "../dominio/llegadas";
import { ETAPAS_DE_PEDIDO, pedidosAbiertos } from "../dominio/pedidos";
import type { ExpedienteDeRecepcion } from "../dominio/recepciones";
import type { OrdenCompra } from "../dominio/tipos";
import { semillaOrdenesCompra, semillaRecepciones } from "./semillas";
import { semillaSeguimientos } from "./semillas-pedidos";

/*
 * Expedientes de recepción y llegadas sembrados (decisiones 9, 12 y 21 del
 * sub-plan 10b). Solo las recepciones costeadas llevan expediente; las demás
 * salen `CAPTURADO`. Aparte, tres precapturas y tres llegadas sobre órdenes
 * abiertas, sin fotos. No toca las semillas de órdenes ni de recepciones.
 */

const SEMILLA_EXPEDIENTES = 2026_12_15;
const RECEPCIONES_COSTEADAS = 15;
const PRECAPTURAS = 3;
/** Fracción del subtotal recibido que suman los gastos de una recepción costeada. */
const GASTO_MINIMO = 0.02;
const GASTO_MAXIMO = 0.07;

function momento(fecha: FechaISO, hora: string): MomentoISO {
  return `${fecha}T${hora}:00`;
}

function menorFecha(a: FechaISO, b: FechaISO): FechaISO {
  return a < b ? a : b;
}

function id(prefijo: string, indice: number): string {
  return `${prefijo}-${String(indice + 1).padStart(4, "0")}`;
}

/** Órdenes abiertas de la semilla, de la más avanzada en su seguimiento a la menos. */
function abiertasPorAvance(hoy: FechaISO): OrdenCompra[] {
  const etapa = new Map(semillaSeguimientos(hoy).map((s) => [s.ordenId, s.etapa]));
  const avance = (orden: OrdenCompra) =>
    ETAPAS_DE_PEDIDO.indexOf(etapa.get(orden.id) ?? "CONFIRMADO");
  return pedidosAbiertos(semillaOrdenesCompra(hoy)).sort(
    (a, b) => avance(b) - avance(a) || a.id.localeCompare(b.id),
  );
}

/** Las órdenes de las llegadas: una vieja en cada sucursal y una de hoy. */
function ordenesDeLlegadas(hoy: FechaISO): OrdenCompra[] {
  const abiertas = abiertasPorAvance(hoy);
  const sucursales = [...new Set(abiertas.map((o) => o.sucursalId))].sort();
  const viejas = sucursales.flatMap((sucursalId) => {
    const orden = abiertas.find((o) => o.sucursalId === sucursalId);
    return orden ? [orden] : [];
  });
  const deHoy = abiertas.find((o) => !viejas.includes(o));
  return deHoy ? [...viejas, deHoy] : viejas;
}

function gastosDe(subtotal: number, prng: ReturnType<typeof crearPrng>): GastoDeCosteo[] {
  const total =
    subtotal * (GASTO_MINIMO + prng.siguiente() * (GASTO_MAXIMO - GASTO_MINIMO));
  const conceptos = prng
    .barajar(CONCEPTOS_DE_GASTO.filter((c) => c !== "OTRO"))
    .slice(0, prng.entero(1, 3));
  return conceptos.map((concepto, i) => ({
    concepto,
    importe: Math.max(1, redondearCentavos((total * (conceptos.length - i)) / 6)),
  }));
}

/** Unos 15 expedientes costeados y 3 precapturas; determinista por `hoy`. */
export function semillaExpedientes(hoy: FechaISO): ExpedienteDeRecepcion[] {
  const prng = crearPrng(SEMILLA_EXPEDIENTES);
  const ordenes = new Map(semillaOrdenesCompra(hoy).map((o) => [o.id, o]));
  const recepciones = semillaRecepciones(hoy);
  const elegidas = prng
    .barajar(recepciones)
    .slice(0, RECEPCIONES_COSTEADAS)
    .sort((a, b) => a.fecha.localeCompare(b.fecha) || a.id.localeCompare(b.id));

  const costeados = elegidas.flatMap((recepcion): ExpedienteDeRecepcion[] => {
    const orden = ordenes.get(recepcion.ordenId);
    if (!orden) return [];
    const subtotal = recepcion.lineas.reduce((s, linea) => {
      const partida = orden.partidas.find((p) => p.id === linea.partidaId);
      return s + linea.cantidad * (partida?.costoUnitario ?? 0);
    }, 0);
    const gastos = gastosDe(subtotal, prng);
    const costeadoEl = menorFecha(sumarDias(recepcion.fecha, prng.entero(1, 3)), hoy);
    return [
      {
        id: "",
        ordenId: orden.id,
        almacenId: recepcion.almacenId,
        recepcionId: recepcion.id,
        estatus: "COSTEADO",
        lineas: recepcion.lineas.map((l) => ({ ...l })),
        capturadoEn: recepcion.creadoEn,
        costeadoEn: momento(costeadoEl, "16:00"),
        costeadoPor: orden.emitidaPor,
        gastos,
        costeo: costeoDeRecepcion(orden, recepcion, gastos),
        sucursalId: recepcion.sucursalId,
        creadoEn: recepcion.creadoEn,
        actualizadoEn: momento(costeadoEl, "16:00"),
      },
    ];
  });

  const conLlegada = new Set(ordenesDeLlegadas(hoy).map((o) => o.id));
  const precapturas = abiertasPorAvance(hoy)
    .filter((o) => !conLlegada.has(o.id))
    .slice(0, PRECAPTURAS)
    .map((orden, i): ExpedienteDeRecepcion => {
      const lineas = pendientePorRecibir(orden)
        .filter((p) => p.pendiente > 0)
        .map((p) => ({
          partidaId: p.partidaId,
          cantidad: Math.min(p.pendiente, Math.ceil(p.pendiente / 2)),
        }));
      const cuando = momento(sumarDias(hoy, -(i % 2)), `0${8 + i}:30`);
      return {
        id: "",
        ordenId: orden.id,
        almacenId: orden.almacenId,
        estatus: "PRECAPTURADO",
        lineas,
        precapturadoEn: cuando,
        precapturadoPor: orden.emitidaPor,
        gastos: [],
        sucursalId: orden.sucursalId,
        creadoEn: cuando,
        actualizadoEn: cuando,
      };
    });

  return [...costeados, ...precapturas].map((expediente, i) => ({
    ...expediente,
    id: id("exp", i),
  }));
}

/**
 * Tres llegadas sin fotos: dos de hace 2 a 4 días sin guía, una en cada
 * sucursal (dan la alerta «guía sin foto»), y una de hoy. Determinista por `hoy`.
 */
export function semillaLlegadas(hoy: FechaISO): LlegadaDeOrden[] {
  const ordenes = ordenesDeLlegadas(hoy);
  return ordenes.map((orden, i): LlegadaDeOrden => {
    const viejaDe = i < ordenes.length - 1;
    const dias = viejaDe ? 2 + (semillaDeTexto(orden.id) % 3) : 0;
    const llegoEn = momento(sumarDias(hoy, -dias), viejaDe ? "17:40" : "08:10");
    return {
      id: id("lle", i),
      ordenId: orden.id,
      llegoEn,
      registradaPor: orden.emitidaPor,
      fotosGuia: [],
      fotosPermisos: [],
      permisosNoAplican: false,
      sucursalId: orden.sucursalId,
      creadoEn: llegoEn,
      actualizadoEn: llegoEn,
    };
  });
}
