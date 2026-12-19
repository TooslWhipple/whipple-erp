import type { Alerta } from "@/nucleo/alertas/tipos";
import { contextoDatos } from "@/nucleo/datos/contexto";
import { formatFecha } from "@/nucleo/formato";
import type { FechaISO } from "@/nucleo/tipos";

import { repoOrdenesCompra } from "./datos/repositorios";
import { repoLlegadas, repoSeguimientosDePedido } from "./datos/repositorios-abasto";
import {
  DIAS_GUIA_SIN_FOTO,
  llegadasSinGuia,
  type LlegadaDeOrden,
} from "./dominio/llegadas";
import {
  pedidosAbiertos,
  retrasoEnDias,
  seguimientoDe,
  type DatosDeSeguimiento,
} from "./dominio/pedidos";
import type { OrdenCompra } from "./dominio/tipos";

/*
 * Alertas del abasto en compras (decisiones 7 y 13 del sub-plan 10b),
 * calculadas al consultar. Este archivo no sale por el índice de compras: el
 * aporte lo carga con `import()` (C1.10).
 */

const REGLA_RETRASO = "compras.pedido-retrasado";
const REGLA_GUIA = "compras.guia-sin-foto";
/** Desde estos días de retraso la alerta es urgente. */
const DIAS_RETRASO_URGENTE = 7;

/** Pedidos abiertos con 1 día de retraso o más: ATENCION, o URGENTE con 7 o más. */
export function alertasPedidosRetrasados(
  ordenes: readonly OrdenCompra[],
  seguimientos: readonly DatosDeSeguimiento[],
  hoy: FechaISO,
): Alerta[] {
  return pedidosAbiertos(ordenes).flatMap((orden) => {
    const seguimiento = seguimientoDe(orden, seguimientos);
    const dias = retrasoEnDias(seguimiento, orden, hoy);
    if (dias < 1) return [];
    return [
      {
        id: `${REGLA_RETRASO}:${orden.id}`,
        regla: REGLA_RETRASO,
        etiquetaRegla: "Pedido retrasado",
        modulo: "compras",
        severidad: dias >= DIAS_RETRASO_URGENTE ? "URGENTE" : "ATENCION",
        titulo: `${orden.folio} lleva ${dias} ${dias === 1 ? "día" : "días"} de retraso`,
        detalle: `Comprometido para el ${formatFecha(seguimiento.fechaComprometida)}; fecha estimada ${formatFecha(seguimiento.eta)}.`,
        fecha: hoy,
        ruta: `/compras/pedidos?id=${orden.id}`,
        permiso: "compras.pedidos.ver",
        sucursalId: orden.sucursalId,
      } satisfies Alerta,
    ];
  });
}

/** Llegadas sin foto de la guía desde hace un día o más: ATENCION. */
export function alertasGuiasSinFoto(
  llegadas: readonly LlegadaDeOrden[],
  ordenes: readonly Pick<OrdenCompra, "id" | "folio">[],
  hoy: FechaISO,
): Alerta[] {
  const folios = new Map(ordenes.map((o) => [o.id, o.folio]));
  return llegadasSinGuia(llegadas, hoy, DIAS_GUIA_SIN_FOTO).map(
    (llegada) =>
      ({
        id: `${REGLA_GUIA}:${llegada.id}`,
        regla: REGLA_GUIA,
        etiquetaRegla: "Guía sin foto",
        modulo: "compras",
        severidad: "ATENCION",
        titulo: `La llegada de ${folios.get(llegada.ordenId) ?? llegada.ordenId} no tiene foto de la guía`,
        detalle: `Llegó el ${formatFecha(llegada.llegoEn.slice(0, 10))}; sube la foto de la guía para confirmarla.`,
        fecha: llegada.llegoEn.slice(0, 10),
        ruta: `/compras/llegadas?id=${llegada.ordenId}`,
        permiso: "compras.llegadas.ver",
        sucursalId: llegada.sucursalId,
      }) satisfies Alerta,
  );
}

/** Las alertas de abasto en compras de todas las sucursales; es lo que carga el aporte. */
export async function alertasDeAbasto(): Promise<Alerta[]> {
  const { hoy } = contextoDatos();
  const [ordenes, seguimientos, llegadas] = await Promise.all([
    repoOrdenesCompra.listarTodas(),
    repoSeguimientosDePedido.listarTodas(),
    repoLlegadas.listarTodas(),
  ]);
  return [
    ...alertasPedidosRetrasados(ordenes, seguimientos, hoy),
    ...alertasGuiasSinFoto(llegadas, ordenes, hoy),
  ];
}
