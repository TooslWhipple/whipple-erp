import { repoClientes, repoProductos } from "@/modulos/catalogos";
import { repoEmbarques, type Embarque } from "@/modulos/comercio-exterior";
import { enTransitoPorProducto, repoOrdenesCompra } from "@/modulos/compras";
import { resumenDeCreditoDeCliente, type SemaforoDeCredito } from "@/modulos/finanzas";
import {
  claveDeTransito,
  coberturaPorSucursal,
  repoMovimientosInventario,
  type CoberturaDeProducto,
} from "@/modulos/inventario";
import { repoPedidos, type Pedido } from "@/modulos/ventas";
import { repoAutorizaciones } from "@/nucleo/autorizaciones";
import { contextoDatos } from "@/nucleo/datos/contexto";
import { storeConfiguracion } from "@/nucleo/modulos/configuracion";
import { solucionPrendida } from "@/nucleo/modulos/solucion-prendida";
import type { IdSolucion } from "@/nucleo/modulos/soluciones";
import { repoSucursales } from "@/nucleo/sesion/repositorios";
import type { FechaISO } from "@/nucleo/tipos";

import type { EntradaDeDetencion } from "../dominio/abasto";

/** Lo que sabe el copiloto de abasto; una parte ausente es una solución apagada. */
export interface ContextoDeAbasto {
  hoy: FechaISO;
  productos: ReadonlyMap<string, string>;
  clientes: ReadonlyMap<string, string>;
  sucursales: ReadonlyMap<string, string>;
  coberturas?: readonly CoberturaDeProducto[];
  embarques?: readonly Embarque[];
  pedidos?: EntradaDeDetencion;
  faltantes: readonly IdSolucion[];
}

/** El semáforo de los clientes con pedidos abiertos, los únicos que se preguntan. */
async function semaforosDe(
  pedidos: readonly Pedido[],
): Promise<ReadonlyMap<string, SemaforoDeCredito>> {
  const clientes = new Set(
    pedidos.filter((p) => p.estado === "ABIERTO").map((p) => p.clienteId),
  );
  const resumenes = await Promise.all([...clientes].map(resumenDeCreditoDeCliente));
  return new Map(resumenes.map((resumen) => [resumen.clienteId, resumen.semaforo]));
}

/**
 * Reúne una vez lo que responde el copiloto de abasto, de la sucursal activa.
 * La cobertura suma el tránsito de compras solo si ese módulo está activo,
 * igual que Inventario visual. Sin autorizaciones o sin crédito prendidos, ese
 * motivo de detención no se evalúa. Solo lee: no escribe nada (decisión 53).
 */
export async function cargarContextoDeAbasto(): Promise<ContextoDeAbasto> {
  const { hoy } = contextoDatos();
  const conCompras = storeConfiguracion.getState().modulosActivos.includes("compras");
  const [conCobertura, conEmbarques, conVentas, conAutorizaciones, conCredito] =
    await Promise.all([
      solucionPrendida("inventario-visual"),
      solucionPrendida("embarques"),
      solucionPrendida("ventas-y-crm"),
      solucionPrendida("autorizaciones"),
      solucionPrendida("credito-y-estado-de-cuenta"),
    ]);
  const [productos, clientes, sucursales, movimientos, ordenes, embarques, pedidos] =
    await Promise.all([
      repoProductos.listar(),
      repoClientes.listar(),
      repoSucursales.listar(),
      repoMovimientosInventario.listar(),
      conCompras ? repoOrdenesCompra.listar() : Promise.resolve([]),
      conEmbarques ? repoEmbarques.listar() : Promise.resolve(undefined),
      conVentas ? repoPedidos.listar() : Promise.resolve(undefined),
    ]);
  const coberturas = coberturaPorSucursal(
    movimientos,
    productos,
    hoy,
    enTransitoPorProducto(ordenes),
  );
  const [autorizaciones, semaforos] = await Promise.all([
    pedidos && conAutorizaciones
      ? repoAutorizaciones.listar()
      : Promise.resolve(undefined),
    pedidos && conCredito ? semaforosDe(pedidos) : Promise.resolve(undefined),
  ]);

  const faltantes: IdSolucion[] = [];
  if (!conCobertura) faltantes.push("inventario-visual");
  if (!conEmbarques) faltantes.push("embarques");
  if (!conVentas) faltantes.push("ventas-y-crm");

  return {
    hoy,
    productos: new Map(productos.map((p) => [p.id, p.descripcion])),
    clientes: new Map(clientes.map((c) => [c.id, c.nombre])),
    sucursales: new Map(sucursales.map((s) => [s.id, s.nombre])),
    ...(conCobertura ? { coberturas } : {}),
    ...(embarques ? { embarques } : {}),
    ...(pedidos
      ? {
          pedidos: {
            pedidos,
            autorizaciones,
            semaforos,
            existencias: new Map(
              coberturas.map((c) => [
                claveDeTransito(c.sucursalId, c.productoId),
                c.existencia,
              ]),
            ),
            inventariables: new Set(
              productos.filter((p) => p.inventariable).map((p) => p.id),
            ),
          },
        }
      : {}),
    faltantes,
  };
}
