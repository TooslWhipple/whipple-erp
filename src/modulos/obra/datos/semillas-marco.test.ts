import { describe, expect, it } from "vitest";

import { semillaClientes } from "@/modulos/catalogos";
import { semillaPedidos } from "@/modulos/ventas";

import {
  avisosDeContrato,
  consumoDeContrato,
  errorDeContrato,
  estadoDeContrato,
  fraccionDeSaldo,
} from "../dominio/contratos-marco";
import { semillaContratosMarco, semillaPedidosDeContrato } from "./semillas-marco";

const FECHAS = ["2026-12-07", "2026-12-17", "2027-01-01", "2027-03-01"];

describe.each(FECHAS)("semilla de contratos marco con hoy %s", (hoy) => {
  const contratos = semillaContratosMarco(hoy);
  const vinculos = semillaPedidosDeContrato(hoy);
  const pedidos = semillaPedidos(hoy);
  const ligadosA = (contratoId: string) =>
    vinculos
      .filter((v) => v.contratoId === contratoId)
      .map((v) => pedidos.find((p) => p.id === v.pedidoId))
      .filter((p) => p !== undefined);

  it("son cuatro contratos CM-AAAA-NNNN válidos sobre clientes activos distintos", () => {
    expect(contratos).toHaveLength(4);
    expect(new Set(contratos.map((c) => c.clienteId)).size).toBe(4);
    const activos = new Set(
      semillaClientes(hoy)
        .filter((c) => c.activo)
        .map((c) => c.id),
    );
    for (const contrato of contratos) {
      expect(contrato.folio).toMatch(/^CM-\d{4}-\d{4}$/);
      expect(activos.has(contrato.clienteId), contrato.id).toBe(true);
      expect(errorDeContrato(contrato), contrato.id).toBeNull();
    }
  });

  it("cada contrato cae en su estado y sus avisos esperados", () => {
    const resumen = contratos.map((contrato) => {
      const consumo = consumoDeContrato(contrato, ligadosA(contrato.id));
      return {
        estado: estadoDeContrato(contrato, consumo, hoy),
        avisos: avisosDeContrato(contrato, consumo, hoy),
        saldo: fraccionDeSaldo(contrato, consumo),
      };
    });
    expect(resumen.map((r) => [r.estado, r.avisos])).toEqual([
      ["VIGENTE", []],
      ["VIGENTE", ["POR_VENCER"]],
      ["VIGENTE", ["POR_AGOTARSE"]],
      ["VENCIDO", []],
    ]);
    expect(resumen[0].saldo).toBeCloseTo(0.65, 2);
    expect(resumen[2].saldo).toBeCloseTo(0.12, 2);
  });

  it("ningún pedido está ligado a dos contratos; cada ligado es del cliente, abierto y en vigencia", () => {
    const ids = vinculos.map((v) => v.pedidoId);
    expect(new Set(ids).size).toBe(ids.length);
    for (const contrato of contratos) {
      const ligados = ligadosA(contrato.id);
      expect(ligados.length, contrato.id).toBeGreaterThan(0);
      for (const pedido of ligados) {
        expect(pedido.clienteId).toBe(contrato.clienteId);
        expect(pedido.estado).not.toBe("CANCELADO");
        expect(pedido.fecha >= contrato.vigenciaInicio).toBe(true);
        expect(pedido.fecha <= contrato.vigenciaFin).toBe(true);
      }
    }
    expect(vinculos.every((v) => pedidos.some((p) => p.id === v.pedidoId))).toBe(true);
  });

  it("el saldo nunca es negativo y el consumo se calcula de los pedidos", () => {
    for (const contrato of contratos) {
      const consumo = consumoDeContrato(contrato, ligadosA(contrato.id));
      expect(consumo.consumido).toBeGreaterThan(0);
      expect(consumo.saldo).toBeGreaterThanOrEqual(0);
    }
  });

  it("es determinista", () => {
    expect(semillaContratosMarco(hoy)).toEqual(contratos);
    expect(semillaPedidosDeContrato(hoy)).toEqual(vinculos);
  });
});
