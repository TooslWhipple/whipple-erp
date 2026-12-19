import { describe, expect, it } from "vitest";

import { vencimientoDeLiga, type LigaDePago } from "../dominio/liga";
import { clabesPorCliente, filasDeLigas, pieDeLiga } from "./agregados";

const HOY = "2026-12-15";

function liga(id: string, extra: Partial<LigaDePago>): LigaDePago {
  return {
    id,
    sucursalId: "suc-001",
    cuentaId: "cxc-0001",
    clienteId: "cli-0001",
    monto: 1_000,
    token: `tok${id}`,
    vence: "2026-12-18",
    cancelada: false,
    creadoEn: "2026-12-11T10:00:00",
    actualizadoEn: "2026-12-11T10:00:00",
    ...extra,
  };
}

const CUENTAS = [
  { id: "cxc-0001", folio: "A-2026-0001", saldo: 1_000 },
  { id: "cxc-0002", folio: "A-2026-0002", saldo: 0 },
];
const CLIENTES = new Map([
  ["cli-0001", "Constructora del Norte"],
  ["cli-0002", "Aceros Peña"],
]);

describe("filasDeLigas", () => {
  it("una activa aparece por vencer, la de ayer como vencida y la pagada con su depósito", () => {
    const filas = filasDeLigas(
      [
        liga("lig-0001", {}),
        liga("lig-0002", { vence: "2026-12-14", creadoEn: "2026-12-07T10:00:00" }),
        liga("lig-0003", {
          cuentaId: "cxc-0002",
          depositoId: "dep-0042",
          creadoEn: "2026-12-12T10:00:00",
        }),
      ],
      CUENTAS,
      CLIENTES,
      HOY,
    );
    expect(filas.map((fila) => [fila.liga.id, fila.estado, fila.vencimiento])).toEqual([
      ["lig-0003", "PAGADA", "Pagada con el depósito dep-0042"],
      ["lig-0001", "ACTIVA", "Vence en 3 días"],
      ["lig-0002", "VENCIDA", "Venció hace 1 día"],
    ]);
    expect(filas[1].folio).toBe("A-2026-0001");
    expect(filas[1].cliente).toBe("Constructora del Norte");
  });
});

describe("pieDeLiga", () => {
  it("el teléfono muestra el vencimiento de la liga, no el de la cuenta por cobrar", () => {
    // La cuenta venció en septiembre; la liga creada hoy vence a los 7 días.
    const cuentas = [
      {
        id: "cxc-0001",
        folio: "A-2026-0005",
        saldo: 1_000,
        fechaVencimiento: "2026-09-25",
      },
      { id: "cxc-0002", folio: "A-2026-0002", saldo: 0, fechaVencimiento: "2026-09-24" },
    ];
    const filas = filasDeLigas(
      [
        liga("lig-0001", { vence: vencimientoDeLiga(HOY), creadoEn: `${HOY}T09:00:00` }),
        liga("lig-0002", {
          cuentaId: "cxc-0002",
          depositoId: "dep-0042",
          creadoEn: "2026-12-12T10:00:00",
        }),
      ],
      cuentas,
      CLIENTES,
      HOY,
    );
    expect(filas.map(pieDeLiga)).toEqual([
      "Constructora del Norte · Vence en 7 días",
      "Constructora del Norte · Pagada con el depósito dep-0042",
    ]);
    // Una sola fuente: el pie repite el texto de la columna Vencimiento.
    for (const fila of filas) expect(pieDeLiga(fila)).toContain(fila.vencimiento);
  });
});

describe("clabesPorCliente", () => {
  it("agrupa la CLABE de cada cliente por banco", () => {
    const grupos = clabesPorCliente(
      [
        {
          clienteId: "cli-0001",
          cuentaBancariaId: "cb-0002",
          clabe: "646180000000000025",
        },
        {
          clienteId: "cli-0002",
          cuentaBancariaId: "cb-0001",
          clabe: "646180000000000038",
        },
        {
          clienteId: "cli-0001",
          cuentaBancariaId: "cb-0001",
          clabe: "646180000000000012",
        },
      ],
      CLIENTES,
      new Map([
        ["cb-0001", "BBVA · Operación Monterrey · 4821"],
        ["cb-0002", "Banorte · Proveedores Monterrey · 1937"],
      ]),
    );
    expect(grupos.map((grupo) => grupo.cliente)).toEqual([
      "Aceros Peña",
      "Constructora del Norte",
    ]);
    expect(grupos[1].porBanco.map((fila) => [fila.cuentaBancariaId, fila.clabe])).toEqual(
      [
        ["cb-0002", "646180000000000025"],
        ["cb-0001", "646180000000000012"],
      ],
    );
  });
});
