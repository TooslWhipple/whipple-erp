import { describe, expect, it } from "vitest";

import { esperadoPorMetodo, type Pago } from "@/modulos/finanzas";
import { totalesDeDocumento } from "@/modulos/ventas";
import { TASA_IVA } from "@/nucleo/dinero";

import { paradasCon } from "../../dominio/fixtures";
import {
  armarEntradaDePedido,
  estadoDeCobranza,
  resumenDeCola,
  resumenDelCierre,
  totalDePedido,
  type RenglonDePedido,
} from "./asesores";

const HOY = "2026-12-07";
const ASESOR = "usr-010";

const RENGLONES: RenglonDePedido[] = [
  {
    productoId: "prd-0001",
    descripcion: "Varilla corrugada 3/8",
    unidad: "PZA",
    cantidad: 4,
    precioUnitario: 150,
  },
  {
    productoId: "prd-0002",
    descripcion: "Alambre recocido",
    unidad: "PZA",
    cantidad: 2,
    precioUnitario: 85.5,
  },
];

function pago(
  parcial: Partial<Pago>,
): Pick<Pago, "tipo" | "registradoPor" | "fecha" | "metodo" | "monto"> {
  return {
    tipo: "COBRO",
    registradoPor: ASESOR,
    fecha: HOY,
    metodo: "EFECTIVO",
    monto: 100,
    ...parcial,
  };
}

describe("pedido del asesor", () => {
  it("un pedido de 4 y 2 piezas arma sus partidas con el IVA y su total cuadra", () => {
    const entrada = armarEntradaDePedido({
      clienteId: "cli-0001",
      vendedorId: ASESOR,
      fecha: HOY,
      renglones: RENGLONES,
      firmadoPor: " Rosa Treviño ",
    });
    expect(entrada.tasaIva).toBe(TASA_IVA);
    expect(entrada.partidas.map((p) => [p.cantidad, p.descuento])).toEqual([
      [4, 0],
      [2, 0],
    ]);
    expect(entrada.notas).toBe("Firmado por Rosa Treviño · app de asesores");
    const totales = totalDePedido(RENGLONES);
    expect(totales).toEqual(totalesDeDocumento(entrada.partidas, TASA_IVA));
    expect(totales.total).toBe(894.36);
  });

  it("sin firma se rechaza", () => {
    expect(() =>
      armarEntradaDePedido({
        clienteId: "cli-0001",
        vendedorId: ASESOR,
        fecha: HOY,
        renglones: RENGLONES,
        firmadoPor: "  ",
      }),
    ).toThrow(/firma/);
  });
});

describe("estadoDeCobranza", () => {
  const cuenta = { saldo: 500, total: 1000, cancelada: false };

  it("una cuenta con vencimiento pasado es VENCIDA y una futura POR_VENCER", () => {
    expect(
      estadoDeCobranza({ ...cuenta, fechaVencimiento: "2026-12-01" }, HOY),
    ).toMatchObject({ clave: "VENCIDA", etiqueta: "Vencida" });
    expect(
      estadoDeCobranza({ ...cuenta, fechaVencimiento: "2026-12-20" }, HOY),
    ).toMatchObject({ clave: "POR_VENCER", etiqueta: "Por vencer" });
  });
});

describe("resumenDelCierre", () => {
  it("cuenta solo los pedidos y pagos de hoy del asesor, con el efectivo de esperadoPorMetodo", () => {
    const pagos = [
      pago({ monto: 300 }),
      pago({ metodo: "TRANSFERENCIA", monto: 1200 }),
      pago({ registradoPor: "usr-011", monto: 999 }),
      pago({ fecha: "2026-12-06", monto: 50 }),
    ];
    const resumen = resumenDelCierre({
      usuarioId: ASESOR,
      hoy: HOY,
      pedidos: [
        { vendedorId: ASESOR, fecha: HOY, estado: "ABIERTO", total: 1000 },
        { vendedorId: ASESOR, fecha: HOY, estado: "CANCELADO", total: 700 },
        { vendedorId: "usr-011", fecha: HOY, estado: "ABIERTO", total: 400 },
        { vendedorId: ASESOR, fecha: "2026-12-06", estado: "ABIERTO", total: 400 },
      ],
      pagos,
      tickets: [
        { cobradoPor: ASESOR, fecha: HOY, folio: "TK-2026-0001" },
        { cobradoPor: "usr-011", fecha: HOY, folio: "TK-2026-0002" },
      ],
      paradas: paradasCon(["VISITADA", "PENDIENTE", "OMITIDA"]),
    });
    expect(resumen).toMatchObject({
      pedidos: 1,
      totalPedidos: 1000,
      cobros: 2,
      totalCobrado: 1500,
      folios: ["TK-2026-0001"],
      visitasHechas: 1,
      visitasPlaneadas: 3,
    });
    expect(resumen.efectivoSugerido).toBe(esperadoPorMetodo(pagos, ASESOR, HOY).EFECTIVO);
    expect(resumen.efectivoSugerido).toBe(300);
  });
});

describe("resumenDeCola", () => {
  it("cuenta pendientes, sincronizadas y fallidas", () => {
    expect(
      resumenDeCola([
        { estado: "PENDIENTE" },
        { estado: "SINCRONIZADA" },
        { estado: "SINCRONIZADA" },
        { estado: "FALLIDA" },
      ]),
    ).toEqual({ pendientes: 1, sincronizadas: 2, fallidas: 1 });
  });
});
