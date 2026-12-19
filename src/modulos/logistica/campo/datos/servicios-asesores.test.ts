import { beforeEach, describe, expect, it } from "vitest";

import { repoPedidos } from "@/modulos/ventas";
import { configurarContextoDatos, contextoDatos } from "@/nucleo/datos/contexto";
import { prepararDatosDePrueba } from "@/nucleo/datos/pruebas";

import type { RutaDeReparto } from "../../dominio/tipos";
import { programarRuta } from "../../datos/servicios";
import { armarEntradaDePedido } from "../dominio/asesores";
import { crearClienteDePrueba, DIA_DE_PRUEBA } from "./fixtures";
import {
  colaDelUsuario,
  enviarCierre,
  fijarSinSenal,
  levantarPedido,
  reintentarAccion,
  sincronizarCola,
  visitarEnRuta,
} from "./servicios-asesores";

const ASESOR = "usr-010";
/** La ruta va al día siguiente: hoy ya tiene la ruta de visitas sembrada del asesor. */
const DIA_DE_LA_RUTA = "2026-12-10";

async function rutaDeVisitas(): Promise<{ ruta: RutaDeReparto; clienteId: string }> {
  const clienteId = await crearClienteDePrueba("Ferretería de Ruta", "8111111111");
  const ruta = await programarRuta({
    tipo: "VISITAS",
    fecha: DIA_DE_LA_RUTA,
    salida: "09:00",
    operadorId: ASESOR,
    paradas: [{ clienteId, motivo: "Levantar pedido de recompra" }],
  });
  return { ruta, clienteId };
}

function entradaDePedido(clienteId: string) {
  return armarEntradaDePedido({
    clienteId,
    vendedorId: ASESOR,
    fecha: DIA_DE_PRUEBA,
    firmadoPor: "Rosa Treviño",
    renglones: [
      {
        productoId: "prd-0001",
        descripcion: "Varilla corrugada 3/8",
        unidad: "PZA",
        cantidad: 4,
        precioUnitario: 150,
      },
    ],
  });
}

async function pedidosDelCliente(clienteId: string) {
  return (await repoPedidos.listarTodas()).filter((p) => p.clienteId === clienteId);
}

function comoUsuario(usuarioId: string): void {
  const contexto = { ...contextoDatos(), usuarioId };
  configurarContextoDatos(() => contexto);
}

describe("servicios de la app de asesores", () => {
  beforeEach(() => prepararDatosDePrueba({ usuarioId: ASESOR, hoy: DIA_DE_PRUEBA }));

  it("con señal un pedido se crea al momento", async () => {
    const { ruta, clienteId } = await rutaDeVisitas();
    const resultado = await levantarPedido(ruta.id, entradaDePedido(clienteId));
    expect(resultado.encolada).toBe(false);
    expect(await pedidosDelCliente(clienteId)).toHaveLength(1);
  });

  it("sin señal el pedido queda en la cola y al sincronizar existe", async () => {
    const { ruta, clienteId } = await rutaDeVisitas();
    await fijarSinSenal(ruta.id, true);
    const resultado = await levantarPedido(ruta.id, entradaDePedido(clienteId));
    expect(resultado.encolada).toBe(true);
    expect(await pedidosDelCliente(clienteId)).toHaveLength(0);

    await fijarSinSenal(ruta.id, false);
    expect(await sincronizarCola()).toEqual({ sincronizadas: 1, fallidas: 0 });
    const pedidos = await pedidosDelCliente(clienteId);
    expect(pedidos).toHaveLength(1);
    const [accion] = await colaDelUsuario();
    expect(accion).toMatchObject({
      estado: "SINCRONIZADA",
      resultado: `Pedido ${pedidos[0].folio}`,
      usuarioId: ASESOR,
    });
  });

  it("un cierre sin cobros queda FALLIDA con su motivo y el pedido de antes se sincroniza", async () => {
    const { ruta, clienteId } = await rutaDeVisitas();
    await fijarSinSenal(ruta.id, true);
    await levantarPedido(ruta.id, entradaDePedido(clienteId));
    await enviarCierre(ruta.id, { fecha: DIA_DE_PRUEBA, efectivoEntregado: 0 });
    await visitarEnRuta(ruta.id, "p-1");

    expect(await sincronizarCola()).toEqual({ sincronizadas: 2, fallidas: 1 });
    const cola = await colaDelUsuario();
    expect(cola.map((a) => [a.accion.tipo, a.estado])).toEqual([
      ["PEDIDO", "SINCRONIZADA"],
      ["CIERRE", "FALLIDA"],
      ["VISITA", "SINCRONIZADA"],
    ]);
    expect(cola[1].error).toMatch(/no hay cobros/);
    expect(await pedidosDelCliente(clienteId)).toHaveLength(1);

    const reintento = await reintentarAccion(cola[1].id);
    expect(reintento.estado).toBe("PENDIENTE");
  });

  it("la cola de un usuario no corre las acciones de otro", async () => {
    const { ruta, clienteId } = await rutaDeVisitas();
    await fijarSinSenal(ruta.id, true);
    await levantarPedido(ruta.id, entradaDePedido(clienteId));

    comoUsuario("usr-011");
    expect(await sincronizarCola()).toEqual({ sincronizadas: 0, fallidas: 0 });
    expect(await colaDelUsuario()).toHaveLength(0);
    expect(await pedidosDelCliente(clienteId)).toHaveLength(0);

    comoUsuario(ASESOR);
    expect((await colaDelUsuario())[0].estado).toBe("PENDIENTE");
  });

  it("dos sincronizaciones simultáneas no duplican el pedido", async () => {
    const { ruta, clienteId } = await rutaDeVisitas();
    await fijarSinSenal(ruta.id, true);
    await levantarPedido(ruta.id, entradaDePedido(clienteId));
    const [primera, segunda] = await Promise.all([sincronizarCola(), sincronizarCola()]);
    expect(primera.sincronizadas + segunda.sincronizadas).toBe(1);
    expect(await pedidosDelCliente(clienteId)).toHaveLength(1);
  });

  it("sincronizar con la cola vacía no hace nada", async () => {
    expect(await sincronizarCola()).toEqual({ sincronizadas: 0, fallidas: 0 });
  });
});
