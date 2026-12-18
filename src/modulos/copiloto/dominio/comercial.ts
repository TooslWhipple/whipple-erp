import { ID_CLIENTE_PUBLICO_EN_GENERAL, type Cliente } from "@/modulos/catalogos";
import type { ParadaDeRuta, RutaDeReparto } from "@/modulos/logistica";
import {
  DIAS_COTIZACION_POR_VENCER,
  DIAS_ENTREGA_ATRASADA_MAXIMO,
  DIAS_ENTREGA_PROXIMA,
  estadoVisibleCotizacion,
  type Cotizacion,
  type Pedido,
} from "@/modulos/ventas";
import { diasEntre } from "@/nucleo/fechas";
import { normalizarBusqueda } from "@/nucleo/formato";
import type { FechaISO } from "@/nucleo/tipos";

/*
 * Reglas del copiloto de ventas (decisión 8 del sub-plan 18). Los umbrales de
 * días son los de la agenda y las alertas de ventas, para que las respuestas
 * no se contradigan. Diseño propio, por validar con Allan.
 */

/** Letras que debe tener una palabra suelta para identificar a un cliente. */
export const LETRAS_MINIMAS_DE_NOMBRE = 5;

export interface SiguienteVisita {
  ruta: RutaDeReparto;
  parada: ParadaDeRuta;
}

/** La primera parada pendiente de la ruta de visitas de hoy del vendedor, si le queda alguna. */
export function siguienteVisita(
  rutas: readonly RutaDeReparto[],
  vendedorId: string,
  hoy: FechaISO,
): SiguienteVisita | undefined {
  return rutas
    .filter(
      (ruta) =>
        ruta.tipo === "VISITAS" &&
        ruta.operadorId === vendedorId &&
        ruta.fecha === hoy &&
        ruta.estado !== "CANCELADA",
    )
    .flatMap((ruta) =>
      ruta.paradas
        .filter((parada) => parada.estado === "PENDIENTE")
        .sort((a, b) => a.orden - b.orden)
        .map((parada) => ({ ruta, parada })),
    )[0];
}

export interface EntregaProxima {
  pedido: Pedido;
  fechaEntrega: FechaISO;
  /** Días de atraso; 0 si no está atrasada. */
  atraso: number;
}

/** Las entregas abiertas del vendedor que salen en su agenda: de la más atrasada a la más lejana. */
export function entregasProximas(
  pedidos: readonly Pedido[],
  vendedorId: string,
  hoy: FechaISO,
): EntregaProxima[] {
  return pedidos
    .flatMap((pedido): EntregaProxima[] => {
      const { estado, fechaEntrega } = pedido;
      if (
        estado !== "ABIERTO" ||
        pedido.vendedorId !== vendedorId ||
        fechaEntrega === undefined
      ) {
        return [];
      }
      const faltan = diasEntre(hoy, fechaEntrega);
      return faltan > DIAS_ENTREGA_PROXIMA || faltan < -DIAS_ENTREGA_ATRASADA_MAXIMO
        ? []
        : [{ pedido, fechaEntrega, atraso: Math.max(0, -faltan) }];
    })
    .sort((a, b) => a.fechaEntrega.localeCompare(b.fechaEntrega));
}

/** Las cotizaciones enviadas y vigentes del vendedor que están por vencer, la más próxima primero. */
export function cotizacionesPorVencer(
  cotizaciones: readonly Cotizacion[],
  vendedorId: string,
  hoy: FechaISO,
): Cotizacion[] {
  return cotizaciones
    .filter(
      (cotizacion) =>
        cotizacion.vendedorId === vendedorId &&
        estadoVisibleCotizacion(cotizacion, hoy) === "ENVIADA" &&
        diasEntre(hoy, cotizacion.vigencia) <= DIAS_COTIZACION_POR_VENCER,
    )
    .sort((a, b) => a.vigencia.localeCompare(b.vigencia));
}

/** Las palabras de un texto ya normalizado, sin signos. */
function palabrasDe(texto: string): Set<string> {
  return new Set(texto.split(/[^\p{L}\p{N}]+/u).filter((palabra) => palabra !== ""));
}

type ClienteConNombre = Pick<Cliente, "id" | "nombre">;

function elDeNombreMasLargo<T extends ClienteConNombre>(
  clientes: readonly T[],
): T | undefined {
  return [...clientes].sort((a, b) => b.nombre.length - a.nombre.length)[0];
}

/**
 * El cliente que nombra la pregunta: por su nombre completo o por una palabra
 * larga que solo lleva uno de los clientes. «Público en general» nunca cuenta.
 */
export function clienteMencionado<T extends ClienteConNombre>(
  pregunta: string,
  clientes: readonly T[],
): T | undefined {
  const texto = normalizarBusqueda(pregunta);
  const candidatos = clientes
    .filter((cliente) => cliente.id !== ID_CLIENTE_PUBLICO_EN_GENERAL)
    .map((cliente) => {
      const nombre = normalizarBusqueda(cliente.nombre);
      return { cliente, nombre, palabras: palabrasDe(nombre) };
    });
  const porNombre = candidatos.filter(({ nombre }) => texto.includes(nombre));
  if (porNombre.length > 0) {
    return elDeNombreMasLargo(porNombre.map(({ cliente }) => cliente));
  }
  const porPalabra = [...palabrasDe(texto)]
    .filter((palabra) => palabra.length >= LETRAS_MINIMAS_DE_NOMBRE)
    .flatMap((palabra) => {
      const conLaPalabra = candidatos.filter(({ palabras }) => palabras.has(palabra));
      return conLaPalabra.length === 1 ? [conLaPalabra[0].cliente] : [];
    });
  return elDeNombreMasLargo(porPalabra);
}

/** El vendedor con peor ritmo contra su meta; quien no tiene meta no compite. */
export function vendedorQueNecesitaAyuda<
  T extends { nombre: string; ritmo: number | null },
>(filas: readonly T[]): (T & { ritmo: number }) | undefined {
  return filas
    .flatMap((fila) => (fila.ritmo === null ? [] : [{ ...fila, ritmo: fila.ritmo }]))
    .sort((a, b) => a.ritmo - b.ritmo || a.nombre.localeCompare(b.nombre))[0];
}
