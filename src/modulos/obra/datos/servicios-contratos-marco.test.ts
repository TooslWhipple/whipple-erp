import { beforeEach, describe, expect, it } from "vitest";

import { importePartida, repoPedidos, type Pedido } from "@/modulos/ventas";
import { prepararDatosDePrueba } from "@/nucleo/datos/pruebas";
import { sumarDias } from "@/nucleo/fechas";

import type { EntradaContratoMarco } from "../dominio/contratos-marco";
import { repoContratosMarco, repoPedidosDeContrato } from "./repositorios-marco";
import {
  contratosConConsumo,
  desligarPedido,
  guardarContratoMarco,
  ligarPedido,
  pedidosLigables,
} from "./servicios-contratos-marco";

const HOY = "2026-12-07";

beforeEach(() => {
  // Un usuario de la Matriz: los pedidos de Guadalajara no le salen en `listar`.
  prepararDatosDePrueba({ usuarioId: "usr-009", sucursalActivaId: "suc-001" });
});

/** Un pedido abierto con producto, de Guadalajara, de un cliente sin contrato sembrado. */
async function pedidoLibreDeGuadalajara(): Promise<Pedido> {
  const [pedidos, contratos] = await Promise.all([
    repoPedidos.listarTodas(),
    repoContratosMarco.listarTodas(),
  ]);
  const conContrato = new Set(contratos.map((c) => c.clienteId));
  const pedido = pedidos.find(
    (p) =>
      p.sucursalId === "suc-002" &&
      p.estado === "ABIERTO" &&
      !conContrato.has(p.clienteId) &&
      p.partidas.some((x) => x.productoId !== undefined),
  );
  if (!pedido) throw new Error("La semilla no trae un pedido libre de Guadalajara.");
  return pedido;
}

/** Un contrato del cliente del pedido, con sus productos al precio del pedido. */
function entradaPara(pedido: Pedido, monto = 10_000_000): EntradaContratoMarco {
  return {
    clienteId: pedido.clienteId,
    titulo: "Suministro de prueba",
    vigenciaInicio: sumarDias(HOY, -90),
    vigenciaFin: sumarDias(HOY, 180),
    montoMaximo: monto,
    partidas: pedido.partidas.flatMap((p) =>
      p.productoId === undefined
        ? []
        : [
            {
              productoId: p.productoId,
              descripcion: p.descripcion,
              unidad: p.unidad,
              precioPactado: p.precioUnitario,
            },
          ],
    ),
  };
}

function netoDe(pedido: Pedido): number {
  return pedido.partidas
    .filter((p) => p.productoId !== undefined)
    .reduce((total, p) => total + importePartida(p), 0);
}

async function consumoDe(contratoId: string): Promise<number> {
  const fila = (await contratosConConsumo(HOY)).find((c) => c.contrato.id === contratoId);
  if (!fila) throw new Error(contratoId);
  return fila.consumo.consumido;
}

describe("guardarContratoMarco", () => {
  it("da de alta uno válido con folio CM-AAAA-NNNN y rechaza uno inválido", async () => {
    const pedido = await pedidoLibreDeGuadalajara();
    const contrato = await guardarContratoMarco(entradaPara(pedido));
    expect(contrato.folio).toMatch(/^CM-2026-\d{4}$/);
    const folios = (await repoContratosMarco.listarTodas()).map((c) => c.folio);
    expect(new Set(folios).size).toBe(folios.length);
    await expect(
      guardarContratoMarco({ ...entradaPara(pedido), montoMaximo: 0 }),
    ).rejects.toThrow("El monto máximo debe ser mayor que cero.");
    await expect(
      guardarContratoMarco({ ...entradaPara(pedido), clienteId: "cli-9999" }),
    ).rejects.toThrow("El cliente del contrato no existe.");
  });

  it("con pedidos ligados no cambia el cliente, no deja fuera un pedido ni baja del consumo", async () => {
    const pedido = await pedidoLibreDeGuadalajara();
    const entrada = entradaPara(pedido);
    const contrato = await guardarContratoMarco(entrada);
    await ligarPedido(contrato.id, pedido.id);
    await expect(
      guardarContratoMarco({ ...entrada, clienteId: "cli-0001" }, contrato.id),
    ).rejects.toThrow(/no puede cambiar de cliente/);
    await expect(
      guardarContratoMarco(
        { ...entrada, vigenciaInicio: sumarDias(pedido.fecha, 1) },
        contrato.id,
      ),
    ).rejects.toThrow(/quedaría fuera de la vigencia/);
    await expect(
      guardarContratoMarco(
        { ...entrada, montoMaximo: Math.floor(netoDe(pedido)) - 1 },
        contrato.id,
      ),
    ).rejects.toThrow(/debajo de lo ya consumido/);
    const editado = await guardarContratoMarco(
      { ...entrada, titulo: "Suministro renovado" },
      contrato.id,
    );
    expect(editado.titulo).toBe("Suministro renovado");
  });
});

describe("ligar y desligar", () => {
  it("ligar un pedido de la otra sucursal sube el consumo y desligarlo lo baja", async () => {
    const pedido = await pedidoLibreDeGuadalajara();
    expect(await repoPedidos.obtener(pedido.id)).toBeUndefined();
    const contrato = await guardarContratoMarco(entradaPara(pedido));
    expect(await consumoDe(contrato.id)).toBe(0);
    await ligarPedido(contrato.id, pedido.id);
    expect(await consumoDe(contrato.id)).toBeCloseTo(netoDe(pedido), 2);
    await desligarPedido(contrato.id, pedido.id);
    expect(await consumoDe(contrato.id)).toBe(0);
    await expect(desligarPedido(contrato.id, pedido.id)).rejects.toThrow(
      "El pedido no está ligado a este contrato.",
    );
  });

  it("ligar uno ya ligado, de otro cliente o sin producto del contrato falla con su motivo", async () => {
    const pedido = await pedidoLibreDeGuadalajara();
    const contrato = await guardarContratoMarco(entradaPara(pedido));
    await ligarPedido(contrato.id, pedido.id);
    await expect(ligarPedido(contrato.id, pedido.id)).rejects.toThrow(
      "El pedido ya está ligado a este contrato.",
    );
    const [vinculo] = await repoPedidosDeContrato.listarTodas();
    await expect(ligarPedido(contrato.id, vinculo.pedidoId)).rejects.toThrow(
      "El pedido es de otro cliente.",
    );

    const sinProducto = await repoPedidos.crear({
      ...pedido,
      folio: "PED-2026-9001",
      sucursalId: "suc-001",
      partidas: [
        {
          descripcion: "Servicio",
          cantidad: 1,
          unidad: "SERVICIO",
          precioUnitario: 900,
          descuento: 0,
        },
      ],
    });
    await expect(ligarPedido(contrato.id, sinProducto.id)).rejects.toThrow(
      "Ningún producto del pedido está en el contrato.",
    );
    const ligables = await pedidosLigables(contrato.id);
    expect(ligables.every((l) => l.pedido.clienteId === pedido.clienteId)).toBe(true);
    expect(ligables.find((l) => l.pedido.id === sinProducto.id)?.motivo).toBe(
      "Ningún producto del pedido está en el contrato.",
    );
    expect(ligables.find((l) => l.pedido.id === pedido.id)?.motivo).toBe(
      "El pedido ya está ligado a este contrato.",
    );
  });
});

describe("contratosConConsumo", () => {
  it("junta los pedidos de las dos sucursales", async () => {
    const deGuadalajara = await pedidoLibreDeGuadalajara();
    const contrato = await guardarContratoMarco(entradaPara(deGuadalajara));
    const deMonterrey = await repoPedidos.crear({
      ...deGuadalajara,
      folio: "PED-2026-9002",
      sucursalId: "suc-001",
    });
    await ligarPedido(contrato.id, deGuadalajara.id);
    await ligarPedido(contrato.id, deMonterrey.id);
    const fila = (await contratosConConsumo(HOY)).find(
      (c) => c.contrato.id === contrato.id,
    );
    expect(fila?.pedidos.map((p) => p.sucursalId).sort()).toEqual(["suc-001", "suc-002"]);
    expect(fila?.consumo.consumido).toBeCloseTo(2 * netoDe(deGuadalajara), 2);
    expect(fila?.estado).toBe("VIGENTE");
  });

  it("trae los cuatro contratos sembrados con su estado", async () => {
    const filas = await contratosConConsumo(HOY);
    expect(filas.map((f) => f.estado)).toEqual([
      "VIGENTE",
      "VIGENTE",
      "VIGENTE",
      "VENCIDO",
    ]);
  });
});
