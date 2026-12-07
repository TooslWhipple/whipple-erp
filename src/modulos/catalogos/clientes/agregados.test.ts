import { describe, expect, it } from "vitest";

import type { Cliente } from "../dominio/tipos";
import { conteoPorEstado, filtrarClientes, kpisClientes } from "./agregados";

function cliente(cambios: Partial<Cliente> & Pick<Cliente, "id">): Cliente {
  return {
    nombre: "Cliente",
    rfc: "CLI200115C01",
    tipoPersona: "MORAL",
    diasCredito: 30,
    vendedorId: "usr-010",
    activo: true,
    creadoEn: "2025-06-10T09:00:00",
    actualizadoEn: "2025-06-10T09:00:00",
    ...cambios,
  };
}

const CLIENTES = [
  cliente({ id: "cli-0001" }),
  cliente({ id: "cli-0002", activo: false, vendedorId: "usr-011" }),
  cliente({ id: "cli-0003", diasCredito: 0, creadoEn: "2026-12-02T09:00:00" }),
  cliente({ id: "cli-0004", vendedorId: "usr-011", creadoEn: "2026-12-05T09:00:00" }),
];

describe("filtrarClientes", () => {
  it("filtra por estado y por vendedor", () => {
    expect(filtrarClientes(CLIENTES, { estado: "inactivos" }).map((c) => c.id)).toEqual([
      "cli-0002",
    ]);
    expect(
      filtrarClientes(CLIENTES, { estado: "activos", vendedorId: "usr-011" }).map(
        (c) => c.id,
      ),
    ).toEqual(["cli-0004"]);
    expect(filtrarClientes(CLIENTES, { estado: "todos" })).toHaveLength(4);
  });
});

describe("conteoPorEstado", () => {
  it("cuenta todos, activos e inactivos", () => {
    expect(conteoPorEstado(CLIENTES)).toEqual({ todos: 4, activos: 3, inactivos: 1 });
  });
});

describe("kpisClientes", () => {
  it("cuenta activos, activos con crédito y altas del mes", () => {
    expect(kpisClientes(CLIENTES, "2026-12-07")).toEqual({
      activos: 3,
      conCredito: 2,
      altasDelMes: 2,
    });
  });
});
