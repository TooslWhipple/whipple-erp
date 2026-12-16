import {
  facturacionYPedidosPorCliente,
  repoAvisos,
  repoContactosDeCliente,
  repoFacturasVenta,
  repoPedidos,
  repoProspectos,
  repoVentasHistoricas,
  type FacturaVenta,
  type Pedido,
} from "@/modulos/ventas";
import { contextoDatos } from "@/nucleo/datos/contexto";

import { repoClientes } from "../datos/repositorios";
import { coincidenciasPendientes } from "../identidad/dominio/coincidencia";
import { repoFuentesDeCliente } from "../identidad/datos/repositorios";
import type { EntradaDeFichas } from "./dominio/ficha";

/** La entrada de las fichas con los documentos completos, para las pestañas de la ficha. */
export interface EntradaCargada extends EntradaDeFichas {
  facturas: readonly FacturaVenta[];
  pedidos: readonly Pedido[];
}

/** Desde cuándo se suma el monto histórico: desde siempre. */
const DESDE_SIEMPRE = "1900-01-01";

/**
 * Lo que necesitan las fichas, de toda la empresa (`listarTodas`): el
 * catálogo de clientes es compartido. La usan la lista, la ficha y la alerta.
 * Vive fuera del índice de `catalogos` porque lee ventas (C7).
 */
export async function cargarEntradaDeFichas(): Promise<EntradaCargada> {
  const [
    clientes,
    facturas,
    pedidos,
    historicas,
    contactos,
    prospectos,
    avisos,
    fuentes,
  ] = await Promise.all([
    repoClientes.listarTodas(),
    repoFacturasVenta.listarTodas(),
    repoPedidos.listarTodas(),
    repoVentasHistoricas.listarTodas(),
    repoContactosDeCliente.listarTodas(),
    repoProspectos.listarTodas(),
    repoAvisos.listarTodas(),
    repoFuentesDeCliente.listarTodas(),
  ]);
  return {
    clientes,
    facturacion: facturacionYPedidosPorCliente(
      facturas,
      pedidos,
      historicas,
      DESDE_SIEMPRE,
      contextoDatos().hoy,
    ),
    facturas,
    pedidos,
    contactos,
    prospectos,
    avisos,
    cruces: coincidenciasPendientes(fuentes, clientes),
  };
}
