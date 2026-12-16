import type { EventoTimeline, TonoChip } from "@/components/shared";
import type { ContratoRenta } from "@/modulos/inmuebles";
import {
  DIAS_TOPE_SIN_CONTACTO,
  ETIQUETA_ACTIVIDAD,
  ETIQUETA_ESTADO_COTIZACION,
  ETIQUETA_ESTADO_FACTURA,
  ETIQUETA_ESTADO_PEDIDO,
  ETIQUETA_EVENTO_DE_AVISO,
  TONO_ESTADO_COTIZACION,
  TONO_ESTADO_FACTURA,
  TONO_ESTADO_PEDIDO,
  estadoVisibleCotizacion,
  type AvisoWhatsapp,
  type CicloDeRecompra,
  type ContactoDeCliente,
  type Cotizacion,
  type FacturaVenta,
  type Pedido,
} from "@/modulos/ventas";
import { formatMoneda } from "@/nucleo/formato";
import type { FechaISO } from "@/nucleo/tipos";

import type { FichaDeCliente } from "./dominio/ficha";

/* ------------------------------------------------------------------ lista */

/** Píldoras de la lista: todos los clientes, los que están en riesgo o los que tienen un cruce por revisar. */
export type FiltroLista = "TODOS" | "EN_RIESGO" | "IDENTIDAD";

/** Valor del filtro de vendedor que no filtra. */
export const TODOS_LOS_VENDEDORES = "todos";

export function filtrarFichas(
  fichas: readonly FichaDeCliente[],
  filtro: FiltroLista,
  vendedorId: string,
): FichaDeCliente[] {
  return fichas.filter(
    (ficha) =>
      (filtro === "TODOS" ||
        (filtro === "EN_RIESGO" && ficha.situacion === "EN_RIESGO") ||
        (filtro === "IDENTIDAD" && ficha.tieneCrucesPorRevisar)) &&
      (vendedorId === TODOS_LOS_VENDEDORES || ficha.cliente.vendedorId === vendedorId),
  );
}

export function conteoDeLista(
  fichas: readonly FichaDeCliente[],
): Record<FiltroLista, number> {
  return {
    TODOS: fichas.length,
    EN_RIESGO: fichas.filter((f) => f.situacion === "EN_RIESGO").length,
    IDENTIDAD: fichas.filter((f) => f.tieneCrucesPorRevisar).length,
  };
}

/** «En 12 d · ciclo 75 d»; atrasada, cuántos días pasó de la próxima compra. */
export function textoDeRecompra(ciclo: CicloDeRecompra | null): string {
  if (ciclo === null) {
    return "Sin ciclo: hacen falta dos compras";
  }
  const dias = ciclo.diasRestantes;
  const cuando = dias > 0 ? `En ${dias} d` : dias === 0 ? "Hoy" : `Pasó hace ${-dias} d`;
  return `${cuando} · ciclo ${ciclo.cicloDias} d`;
}

/** «19 d de 30 permitidos». */
export function textoSinContacto(dias: number | null): string {
  return dias === null
    ? "Sin contacto registrado"
    : `${dias} d de ${DIAS_TOPE_SIN_CONTACTO} permitidos`;
}

/* ------------------------------------------------------------------ resumen */

/** Contratos de renta vigentes del cliente: cuántos y la renta mensual que suman. */
export function contratosVigentes(
  contratos: readonly Pick<ContratoRenta, "clienteId" | "estado" | "rentaMensual">[],
  clienteId: string,
): { cantidad: number; rentaMensual: number } {
  const vigentes = contratos.filter(
    (c) => c.clienteId === clienteId && c.estado === "VIGENTE",
  );
  return {
    cantidad: vigentes.length,
    rentaMensual: vigentes.reduce((suma, c) => suma + c.rentaMensual, 0),
  };
}

/* ------------------------------------------------------------------ compras */

export type TipoDeCompra = "FACTURA" | "PEDIDO" | "COTIZACION";

export const ETIQUETA_TIPO_COMPRA: Record<TipoDeCompra, string> = {
  FACTURA: "Factura",
  PEDIDO: "Pedido",
  COTIZACION: "Cotización",
};

/** Un documento de venta del cliente, con la pantalla y el permiso para abrirlo. */
export interface CompraDeCliente {
  id: string;
  tipo: TipoDeCompra;
  folio: string;
  fecha: FechaISO;
  estado: string;
  tono: TonoChip;
  total: number;
  sucursalId: string;
  ruta: string;
  permiso: string;
}

/** Facturas, pedidos y cotizaciones del cliente, de lo más reciente a lo más antiguo. */
export function comprasDelCliente(
  documentos: {
    facturas: readonly FacturaVenta[];
    pedidos: readonly Pedido[];
    cotizaciones: readonly Cotizacion[];
  },
  clienteId: string,
  hoy: FechaISO,
): CompraDeCliente[] {
  const filas: CompraDeCliente[] = [
    ...documentos.facturas
      .filter((f) => f.clienteId === clienteId)
      .map((f) => ({
        id: f.id,
        tipo: "FACTURA" as const,
        folio: f.folio,
        fecha: f.fecha,
        estado: ETIQUETA_ESTADO_FACTURA[f.estado],
        tono: TONO_ESTADO_FACTURA[f.estado],
        total: f.total,
        sucursalId: f.sucursalId,
        ruta: `/ventas/facturas/${f.id}`,
        permiso: "ventas.facturas.ver",
      })),
    ...documentos.pedidos
      .filter((p) => p.clienteId === clienteId)
      .map((p) => ({
        id: p.id,
        tipo: "PEDIDO" as const,
        folio: p.folio,
        fecha: p.fecha,
        estado: ETIQUETA_ESTADO_PEDIDO[p.estado],
        tono: TONO_ESTADO_PEDIDO[p.estado],
        total: p.total,
        sucursalId: p.sucursalId,
        ruta: "/ventas/pedidos",
        permiso: "ventas.pedidos.ver",
      })),
    ...documentos.cotizaciones
      .filter((c) => c.clienteId === clienteId)
      .map((c) => {
        const estado = estadoVisibleCotizacion(c, hoy);
        return {
          id: c.id,
          tipo: "COTIZACION" as const,
          folio: c.folio,
          fecha: c.fecha,
          estado: ETIQUETA_ESTADO_COTIZACION[estado],
          tono: TONO_ESTADO_COTIZACION[estado],
          total: c.total,
          sucursalId: c.sucursalId,
          ruta: `/ventas/cotizaciones/${c.id}`,
          permiso: "ventas.cotizaciones.ver",
        };
      }),
  ];
  return filas.sort(
    (a, b) => b.fecha.localeCompare(a.fecha) || b.folio.localeCompare(a.folio),
  );
}

/**
 * Un documento se abre solo con `ventas-y-crm` prendida, el permiso de verlo
 * y si es de la sucursal activa (o la activa es «Todas»).
 */
export function enlaceDeCompra(
  compra: CompraDeCliente,
  conVentas: boolean,
  sucursalActivaId: string | null,
  puede: (permiso: string) => boolean,
): string | undefined {
  return conVentas &&
    puede(compra.permiso) &&
    (sucursalActivaId === null || sucursalActivaId === compra.sucursalId)
    ? compra.ruta
    : undefined;
}

/* ------------------------------------------------------------------ actividad */

/**
 * Línea de actividad del cliente: contactos, avisos enviados, facturas y
 * pedidos, de lo más reciente a lo más antiguo. Los avisos en borrador o
 * descartados no son actividad.
 */
export function actividadDelCliente(
  fuentes: {
    contactos: readonly ContactoDeCliente[];
    avisos: readonly AvisoWhatsapp[];
    facturas: readonly FacturaVenta[];
    pedidos: readonly Pedido[];
  },
  clienteId: string,
): EventoTimeline[] {
  const eventos: EventoTimeline[] = [
    ...fuentes.contactos
      .filter((c) => c.clienteId === clienteId)
      .map((c) => ({
        id: c.id,
        titulo: ETIQUETA_ACTIVIDAD[c.tipo],
        detalle: c.nota,
        fecha: c.fecha,
        tono: "azul" as const,
      })),
    ...fuentes.avisos
      .filter((a) => a.clienteId === clienteId && a.estado === "ENVIADO" && a.enviadoEn)
      .map((a) => ({
        id: a.id,
        titulo: "WhatsApp enviado",
        detalle: `${ETIQUETA_EVENTO_DE_AVISO[a.evento]}${a.origen.folio ? ` ${a.origen.folio}` : ""}`,
        fecha: (a.enviadoEn ?? a.actualizadoEn).slice(0, 10),
        tono: "verde" as const,
      })),
    ...fuentes.facturas
      .filter((f) => f.clienteId === clienteId)
      .map((f) => ({
        id: f.id,
        titulo: `Factura ${f.folio}`,
        detalle: `${formatMoneda(f.total)} · ${ETIQUETA_ESTADO_FACTURA[f.estado]}`,
        fecha: f.fecha,
        tono: "morado" as const,
      })),
    ...fuentes.pedidos
      .filter((p) => p.clienteId === clienteId)
      .map((p) => ({
        id: p.id,
        titulo: `Pedido ${p.folio}`,
        detalle: `${formatMoneda(p.total)} · ${ETIQUETA_ESTADO_PEDIDO[p.estado]}`,
        fecha: p.fecha,
        tono: "neutro" as const,
      })),
  ];
  return eventos.sort(
    (a, b) => (b.fecha ?? "").localeCompare(a.fecha ?? "") || a.id.localeCompare(b.id),
  );
}
