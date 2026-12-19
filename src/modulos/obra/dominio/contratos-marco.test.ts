import { describe, expect, it } from "vitest";

import type { Pedido } from "@/modulos/ventas";

import {
  avisosDeContrato,
  consumoDeContrato,
  errorAlEditarContrato,
  errorDeContrato,
  errorDeFinDeVigencia,
  errorDeInicioDeVigencia,
  errorParaLigar,
  estadoDeContrato,
  nivelDeSaldo,
  type ContratoMarco,
  type EntradaContratoMarco,
} from "./contratos-marco";

const HOY = "2026-12-07";
const MOMENTO = "2026-12-01T09:00:00-06:00";

function unContrato(parcial: Partial<ContratoMarco> = {}): ContratoMarco {
  return {
    id: "cm-0001",
    creadoEn: MOMENTO,
    actualizadoEn: MOMENTO,
    folio: "CM-2026-0001",
    clienteId: "cli-0001",
    titulo: "Suministro anual",
    vigenciaInicio: "2026-06-01",
    vigenciaFin: "2027-05-31",
    montoMaximo: 100_000,
    partidas: [
      { productoId: "prod-1", descripcion: "Cemento", unidad: "PZA", precioPactado: 100 },
      { productoId: "prod-2", descripcion: "Varilla", unidad: "PZA", precioPactado: 200 },
    ],
    ...parcial,
  };
}

function unPedido(parcial: Partial<Pedido> = {}): Pedido {
  return {
    id: "ped-0001",
    creadoEn: MOMENTO,
    actualizadoEn: MOMENTO,
    sucursalId: "suc-001",
    folio: "PED-2026-0001",
    fecha: "2026-11-15",
    vendedorId: "usr-010",
    clienteId: "cli-0001",
    estado: "ABIERTO",
    tasaIva: 0.16,
    subtotal: 0,
    descuento: 0,
    iva: 0,
    total: 0,
    partidas: [
      {
        productoId: "prod-1",
        descripcion: "Cemento",
        cantidad: 100,
        unidad: "PZA",
        precioUnitario: 100,
        descuento: 0,
      },
      {
        productoId: "prod-2",
        descripcion: "Varilla",
        cantidad: 100,
        unidad: "PZA",
        precioUnitario: 200,
        descuento: 0,
      },
    ],
    ...parcial,
  };
}

function entradaDe(contrato: ContratoMarco): EntradaContratoMarco {
  return {
    clienteId: contrato.clienteId,
    titulo: contrato.titulo,
    vigenciaInicio: contrato.vigenciaInicio,
    vigenciaFin: contrato.vigenciaFin,
    montoMaximo: contrato.montoMaximo,
    partidas: contrato.partidas,
  };
}

describe("consumo", () => {
  it("con monto 100,000 y pedidos por 30,000 netos queda saldo 70,000 y fracción 0.3", () => {
    const consumo = consumoDeContrato(unContrato(), [unPedido()]);
    expect(consumo.consumido).toBe(30_000);
    expect(consumo.saldo).toBe(70_000);
    expect(consumo.fraccionConsumida).toBeCloseTo(0.3, 10);
    expect(consumo.porPartida).toEqual([
      { indice: 0, cantidad: 100, importe: 10_000, precioDistinto: false },
      { indice: 1, cantidad: 100, importe: 20_000, precioDistinto: false },
    ]);
  });

  it("cuenta el neto con descuento, ignora partidas ajenas y marca el precio distinto", () => {
    const pedido = unPedido({
      partidas: [
        {
          productoId: "prod-1",
          descripcion: "Cemento",
          cantidad: 10,
          unidad: "PZA",
          precioUnitario: 110,
          descuento: 10,
        },
        {
          productoId: "prod-9",
          descripcion: "Ajeno",
          cantidad: 10,
          unidad: "PZA",
          precioUnitario: 1_000,
          descuento: 0,
        },
        {
          descripcion: "Flete",
          cantidad: 1,
          unidad: "SERVICIO",
          precioUnitario: 500,
          descuento: 0,
        },
      ],
    });
    const consumo = consumoDeContrato(unContrato(), [pedido]);
    expect(consumo.consumido).toBe(990);
    expect(consumo.porPartida[0]).toEqual({
      indice: 0,
      cantidad: 10,
      importe: 990,
      precioDistinto: true,
    });
    expect(consumo.porPartida[1].importe).toBe(0);
  });

  it("un pedido cancelado deja de consumir", () => {
    const consumo = consumoDeContrato(unContrato(), [unPedido({ estado: "CANCELADO" })]);
    expect(consumo.consumido).toBe(0);
    expect(consumo.saldo).toBe(100_000);
  });
});

describe("estado y avisos", () => {
  const conSaldo = (saldo: number) => ({ saldo });

  it("con saldo de 20,000 de 100,000 avisa «Por agotarse» y con 19,999 también; con 20,001 no", () => {
    const contrato = unContrato();
    expect(avisosDeContrato(contrato, conSaldo(20_000), HOY)).toEqual(["POR_AGOTARSE"]);
    expect(avisosDeContrato(contrato, conSaldo(19_999), HOY)).toEqual(["POR_AGOTARSE"]);
    expect(avisosDeContrato(contrato, conSaldo(20_001), HOY)).toEqual([]);
  });

  it("con 30 días al fin avisa «Por vencer» y con 31 no", () => {
    expect(
      avisosDeContrato(unContrato({ vigenciaFin: "2027-01-06" }), conSaldo(90_000), HOY),
    ).toEqual(["POR_VENCER"]);
    expect(
      avisosDeContrato(unContrato({ vigenciaFin: "2027-01-07" }), conSaldo(90_000), HOY),
    ).toEqual([]);
  });

  it("vencido al día siguiente del fin, agotado con saldo cero y vencido gana a agotado", () => {
    const terminaHoy = unContrato({ vigenciaFin: HOY });
    expect(estadoDeContrato(terminaHoy, conSaldo(10), HOY)).toBe("VIGENTE");
    expect(estadoDeContrato(terminaHoy, conSaldo(10), "2026-12-08")).toBe("VENCIDO");
    expect(estadoDeContrato(unContrato(), conSaldo(0), HOY)).toBe("AGOTADO");
    expect(estadoDeContrato(terminaHoy, conSaldo(0), "2026-12-08")).toBe("VENCIDO");
    expect(
      estadoDeContrato(unContrato({ vigenciaInicio: "2026-12-08" }), conSaldo(1), HOY),
    ).toBe("POR_INICIAR");
  });

  it("un contrato con vigencia de un solo día está vigente ese día", () => {
    const unDia = unContrato({ vigenciaInicio: HOY, vigenciaFin: HOY });
    expect(estadoDeContrato(unDia, conSaldo(100_000), HOY)).toBe("VIGENTE");
    expect(avisosDeContrato(unDia, conSaldo(100_000), HOY)).toEqual(["POR_VENCER"]);
  });

  it("un contrato vencido o agotado no trae avisos", () => {
    expect(
      avisosDeContrato(unContrato({ vigenciaFin: "2026-12-06" }), conSaldo(1_000), HOY),
    ).toEqual([]);
    expect(avisosDeContrato(unContrato(), conSaldo(0), HOY)).toEqual([]);
  });

  it("el saldo es holgado arriba de 20%, bajo hasta 5% y crítico desde ahí", () => {
    expect(nivelDeSaldo(0.25)).toBe("HOLGADO");
    expect(nivelDeSaldo(0.2)).toBe("BAJO");
    expect(nivelDeSaldo(0.05)).toBe("CRITICO");
    expect(nivelDeSaldo(0.04)).toBe("CRITICO");
  });
});

describe("errorDeContrato", () => {
  const valido = entradaDe(unContrato());

  it("acepta un contrato completo y uno de un solo día", () => {
    expect(errorDeContrato(valido)).toBeNull();
    expect(
      errorDeContrato({ ...valido, vigenciaInicio: HOY, vigenciaFin: HOY }),
    ).toBeNull();
  });

  it("rechaza título vacío, fin anterior al inicio, monto cero o negativo, sin partidas, precio cero y producto repetido", () => {
    expect(errorDeContrato({ ...valido, titulo: " " })).toMatch(/título/);
    expect(errorDeContrato({ ...valido, vigenciaFin: "2026-05-31" })).toMatch(/anterior/);
    expect(errorDeContrato({ ...valido, montoMaximo: 0 })).toMatch(/monto máximo/);
    expect(errorDeContrato({ ...valido, montoMaximo: -1 })).toMatch(/monto máximo/);
    expect(errorDeContrato({ ...valido, partidas: [] })).toMatch(/al menos una partida/);
    expect(
      errorDeContrato({
        ...valido,
        partidas: [{ ...valido.partidas[0], precioPactado: 0 }],
      }),
    ).toMatch(/precio pactado/);
    expect(
      errorDeContrato({
        ...valido,
        partidas: [valido.partidas[0], { ...valido.partidas[0], precioPactado: 5 }],
      }),
    ).toMatch(/dos partidas/);
  });

  it("rechaza una vigencia sin inicio o sin fin", () => {
    expect(errorDeContrato({ ...valido, vigenciaInicio: "", vigenciaFin: "" })).toBe(
      "Elige el inicio de la vigencia.",
    );
    expect(errorDeContrato({ ...valido, vigenciaInicio: "" })).toBe(
      "Elige el inicio de la vigencia.",
    );
    expect(errorDeContrato({ ...valido, vigenciaFin: "" })).toBe(
      "Elige el fin de la vigencia.",
    );
  });
});

describe("predicados de la vigencia", () => {
  it("el inicio vacío lo dice el predicado del inicio, no el del fin", () => {
    expect(errorDeInicioDeVigencia("")).toBe("Elige el inicio de la vigencia.");
    expect(errorDeInicioDeVigencia(HOY)).toBeNull();
    expect(errorDeFinDeVigencia("", HOY)).toBeNull();
    expect(errorDeFinDeVigencia("", "")).toBe("Elige el fin de la vigencia.");
    expect(errorDeFinDeVigencia(HOY, HOY)).toBeNull();
  });
});

describe("errorParaLigar", () => {
  const contrato = unContrato();

  it("un pedido del cliente, en vigencia y con producto del contrato se liga", () => {
    expect(errorParaLigar(contrato, unPedido(), [])).toBeNull();
  });

  it("rechaza otro cliente, fuera de vigencia, cancelado, ya ligado y sin producto del contrato", () => {
    expect(errorParaLigar(contrato, unPedido({ clienteId: "cli-0002" }), [])).toBe(
      "El pedido es de otro cliente.",
    );
    expect(errorParaLigar(contrato, unPedido({ fecha: "2026-05-31" }), [])).toMatch(
      /fuera de la vigencia/,
    );
    expect(errorParaLigar(contrato, unPedido({ estado: "CANCELADO" }), [])).toBe(
      "El pedido está cancelado.",
    );
    const vinculo = (contratoId: string) => ({
      id: "pdc-0001",
      creadoEn: MOMENTO,
      actualizadoEn: MOMENTO,
      contratoId,
      pedidoId: "ped-0001",
    });
    expect(errorParaLigar(contrato, unPedido(), [vinculo("cm-0002")])).toBe(
      "El pedido ya está ligado a otro contrato.",
    );
    expect(errorParaLigar(contrato, unPedido(), [vinculo(contrato.id)])).toBe(
      "El pedido ya está ligado a este contrato.",
    );
    expect(
      errorParaLigar(
        contrato,
        unPedido({
          partidas: [
            {
              descripcion: "Lote",
              cantidad: 1,
              unidad: "LOTE",
              precioUnitario: 5,
              descuento: 0,
            },
          ],
        }),
        [],
      ),
    ).toBe("Ningún producto del pedido está en el contrato.");
  });
});

describe("errorAlEditarContrato", () => {
  const contrato = unContrato();
  const ligados = [unPedido()];

  it("sin pedidos ligados todo se puede editar", () => {
    expect(
      errorAlEditarContrato(
        contrato,
        { ...entradaDe(contrato), clienteId: "cli-0002" },
        [],
      ),
    ).toBeNull();
  });

  it("con pedidos ligados no cambia de cliente, no deja fuera un pedido y no baja del consumo", () => {
    expect(
      errorAlEditarContrato(
        contrato,
        { ...entradaDe(contrato), clienteId: "cli-0002" },
        ligados,
      ),
    ).toMatch(/cliente/);
    expect(
      errorAlEditarContrato(
        contrato,
        { ...entradaDe(contrato), vigenciaInicio: "2026-11-16" },
        ligados,
      ),
    ).toMatch(/PED-2026-0001 quedaría fuera/);
    expect(
      errorAlEditarContrato(
        contrato,
        { ...entradaDe(contrato), montoMaximo: 29_999 },
        ligados,
      ),
    ).toMatch(/debajo de lo ya consumido/);
    expect(
      errorAlEditarContrato(
        contrato,
        { ...entradaDe(contrato), montoMaximo: 30_000 },
        ligados,
      ),
    ).toBeNull();
    expect(
      errorAlEditarContrato(
        contrato,
        {
          ...entradaDe(contrato),
          partidas: [
            {
              productoId: "prod-7",
              descripcion: "Otro",
              unidad: "PZA",
              precioPactado: 1,
            },
          ],
        },
        ligados,
      ),
    ).toMatch(/sin productos del contrato/);
  });
});
