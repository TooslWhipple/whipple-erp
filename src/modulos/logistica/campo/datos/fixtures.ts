import { repoClientes } from "@/modulos/catalogos";
import { repoPedidos, type Pedido } from "@/modulos/ventas";

import type { RutaDeReparto } from "../../dominio/tipos";
import { programarRuta } from "../../datos/servicios";

/** Constructores de datos para las pruebas de servicios de la app de campo. */

/** U-05 de la Matriz: en un día sin semilla está libre. */
export const UNIDAD_DE_PRUEBA = "uni-0002";
/** Un día sin rutas sembradas. */
export const DIA_DE_PRUEBA = "2026-12-09";

/** Cliente nuevo; sin `telefono`, el aviso queda fallido. */
export async function crearClienteDePrueba(
  nombre: string,
  telefono?: string,
): Promise<string> {
  const cliente = await repoClientes.crear({
    nombre,
    rfc: "XAXX010101000",
    tipoPersona: "MORAL",
    diasCredito: 30,
    activo: true,
    ...(telefono ? { telefono } : {}),
  });
  return cliente.id;
}

/** Pedido abierto de 1 000 + IVA, escrito directo en el repositorio. */
export async function crearPedidoDePrueba(
  clienteId: string,
  folio: string,
  sucursalId = "suc-001",
): Promise<Pedido> {
  return repoPedidos.crear({
    sucursalId,
    folio,
    fecha: DIA_DE_PRUEBA,
    vendedorId: "usr-010",
    clienteId,
    partidas: [
      {
        descripcion: "Varilla corrugada 3/8",
        cantidad: 10,
        unidad: "PZA",
        precioUnitario: 100,
        descuento: 0,
      },
    ],
    tasaIva: 0.16,
    subtotal: 1000,
    descuento: 0,
    iva: 160,
    total: 1160,
    estado: "ABIERTO",
  });
}

/**
 * Ruta de reparto programada con una parada por cliente: el primero con
 * teléfono y el segundo sin él, cada uno con su pedido abierto.
 */
export async function crearRutaDePrueba(): Promise<{
  ruta: RutaDeReparto;
  pedidos: Pedido[];
}> {
  const conTelefono = await crearClienteDePrueba("Aceros de Prueba", "8112345678");
  const sinTelefono = await crearClienteDePrueba("Obras sin Teléfono");
  const pedidos = [
    await crearPedidoDePrueba(conTelefono, "PED-PRUEBA-1"),
    await crearPedidoDePrueba(sinTelefono, "PED-PRUEBA-2"),
  ];
  const ruta = await programarRuta({
    tipo: "REPARTO",
    fecha: DIA_DE_PRUEBA,
    salida: "09:00",
    unidadId: UNIDAD_DE_PRUEBA,
    operadorId: "usr-017",
    paradas: pedidos.map((p) => ({
      clienteId: p.clienteId,
      pedidoId: p.id,
      motivo: `Entrega del pedido ${p.folio}`,
    })),
  });
  return { ruta, pedidos };
}
