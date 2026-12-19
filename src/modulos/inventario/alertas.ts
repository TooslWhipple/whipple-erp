import { repoClientes, repoProductos } from "@/modulos/catalogos";
import { enTransitoPorProducto, repoOrdenesCompra } from "@/modulos/compras";
import type { Alerta } from "@/nucleo/alertas/tipos";
import { contextoDatos } from "@/nucleo/datos/contexto";
import { diasEntre } from "@/nucleo/fechas";
import { formatFecha, formatNumero } from "@/nucleo/formato";
import type { FechaISO } from "@/nucleo/tipos";

import { repoCascos, repoDanos, repoMovimientosInventario } from "./datos/repositorios";
import { DIAS_SALDO_VIEJO, ETIQUETA_TIPO_CASCO, saldosDeCascos } from "./dominio/cascos";
import {
  DIAS_REPONER,
  coberturaPorSucursal,
  type CoberturaDeProducto,
} from "./dominio/cobertura";
import { ETIQUETA_TIPO_DANO } from "./dominio/danos";
import type { DanoDeMercancia, MovimientoDeCascos } from "./dominio/tipos";

/*
 * Alertas de abasto (decisión 16), calculadas al consultar. Cada una lleva a
 * su pantalla y la ve quien tiene el `.ver` de esa pantalla. Este archivo no
 * sale por el índice de inventario: el aporte lo carga con `import()`, así
 * que puede importar el índice de compras sin cerrar un ciclo.
 */

const REGLA_DANO = "inventario.dano-sin-atender";
const REGLA_COBERTURA = "inventario.cobertura-critica";
const REGLA_CASCO = "inventario.casco-sin-devolver";
/** Un daño por realizar avisa después de estos días, y es urgente después de un mes. */
const DIAS_DANO_ATENCION = 7;
const DIAS_DANO_URGENTE = 30;

/** Daños por realizar de más de 7 días (ATENCION) o de más de 30 (URGENTE). */
export function alertasDanosSinAtender(
  danos: readonly DanoDeMercancia[],
  hoy: FechaISO,
  nombreProducto: ReadonlyMap<string, string>,
): Alerta[] {
  return danos
    .filter(
      (dano) =>
        dano.estatus === "POR_REALIZAR" &&
        diasEntre(dano.fecha, hoy) > DIAS_DANO_ATENCION,
    )
    .map((dano) => {
      const dias = diasEntre(dano.fecha, hoy);
      return {
        id: `${REGLA_DANO}:${dano.id}`,
        regla: REGLA_DANO,
        etiquetaRegla: "Mercancía dañada sin atender",
        modulo: "inventario",
        severidad: dias > DIAS_DANO_URGENTE ? "URGENTE" : "ATENCION",
        titulo: `${dano.folio} lleva ${dias} días sin atender`,
        detalle: `${formatNumero(dano.cantidad)} de ${nombreProducto.get(dano.productoId) ?? dano.productoId} (${ETIQUETA_TIPO_DANO[dano.tipoDano].toLowerCase()}), registrado el ${formatFecha(dano.fecha)}.`,
        fecha: dano.fecha,
        ruta: `/inventario/danados?id=${dano.id}`,
        permiso: "inventario.danados.ver",
        sucursalId: dano.sucursalId,
      } satisfies Alerta;
    });
}

/**
 * Una alerta por sucursal con productos por reponer: ATENCION, o URGENTE si
 * alguno ya no tiene existencia.
 */
export function alertasCoberturaCritica(
  filas: readonly CoberturaDeProducto[],
  hoy: FechaISO,
): Alerta[] {
  const porSucursal = new Map<string, CoberturaDeProducto[]>();
  for (const fila of filas.filter((f) => f.nivel === "REPONER")) {
    porSucursal.set(fila.sucursalId, [...(porSucursal.get(fila.sucursalId) ?? []), fila]);
  }
  return [...porSucursal.entries()].map(([sucursalId, criticas]) => {
    const agotados = criticas.filter((f) => f.existencia <= 0).length;
    return {
      id: `${REGLA_COBERTURA}:${sucursalId}`,
      regla: REGLA_COBERTURA,
      etiquetaRegla: "Cobertura de inventario crítica",
      modulo: "inventario",
      severidad: agotados > 0 ? "URGENTE" : "ATENCION",
      titulo: `${criticas.length} ${criticas.length === 1 ? "producto" : "productos"} por reponer`,
      detalle:
        agotados > 0
          ? `Cubren menos de ${DIAS_REPONER} días de consumo; ${agotados} ya sin existencia.`
          : `Cubren menos de ${DIAS_REPONER} días de consumo.`,
      fecha: hoy,
      ruta: "/inventario/cobertura",
      permiso: "inventario.cobertura.ver",
      sucursalId,
    } satisfies Alerta;
  });
}

/** Saldos de cascos con más de 30 días sin devolver, uno por sucursal, cliente y tipo. */
export function alertasCascosSinDevolver(
  movimientos: readonly MovimientoDeCascos[],
  hoy: FechaISO,
  nombreCliente: ReadonlyMap<string, string>,
): Alerta[] {
  return saldosDeCascos(movimientos, hoy)
    .filter((saldo) => saldo.antiguedad > DIAS_SALDO_VIEJO)
    .map(
      (saldo) =>
        ({
          id: `${REGLA_CASCO}:${saldo.sucursalId}|${saldo.clienteId}|${saldo.tipo}`,
          regla: REGLA_CASCO,
          etiquetaRegla: "Cascos sin devolver",
          modulo: "inventario",
          severidad: "ATENCION",
          titulo: `${nombreCliente.get(saldo.clienteId) ?? saldo.clienteId} debe ${saldo.saldo} cascos ${ETIQUETA_TIPO_CASCO[saldo.tipo]}`,
          detalle: `El más viejo se entregó hace ${saldo.antiguedad} días.`,
          fecha: hoy,
          ruta: "/inventario/cascos",
          permiso: "inventario.cascos.ver",
          sucursalId: saldo.sucursalId,
        }) satisfies Alerta,
    );
}

/**
 * Las alertas de abasto de todas las sucursales; es lo que carga el aporte. La
 * de cobertura suma el tránsito de compras solo si ese módulo está activo,
 * igual que la pantalla.
 */
export async function alertasDeAbasto(): Promise<Alerta[]> {
  const { storeConfiguracion } = await import("@/nucleo/modulos/configuracion");
  const conCompras = storeConfiguracion.getState().modulosActivos.includes("compras");
  const { hoy } = contextoDatos();
  const [danos, movimientos, cascos, productos, clientes, ordenes] = await Promise.all([
    repoDanos.listarTodas(),
    repoMovimientosInventario.listarTodas(),
    repoCascos.listarTodas(),
    repoProductos.listarTodas(),
    repoClientes.listarTodas(),
    conCompras ? repoOrdenesCompra.listarTodas() : Promise.resolve([]),
  ]);
  return [
    ...alertasDanosSinAtender(
      danos,
      hoy,
      new Map(productos.map((p) => [p.id, p.descripcion])),
    ),
    ...alertasCoberturaCritica(
      coberturaPorSucursal(movimientos, productos, hoy, enTransitoPorProducto(ordenes)),
      hoy,
    ),
    ...alertasCascosSinDevolver(
      cascos,
      hoy,
      new Map(clientes.map((c) => [c.id, c.nombre])),
    ),
  ];
}
