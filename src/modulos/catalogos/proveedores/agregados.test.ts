import { describe, expect, it } from "vitest";

import type { Proveedor } from "../dominio/tipos";
import {
  conteoPorTipo,
  filtrarProveedores,
  kpisProveedores,
  partidasEnCelda,
} from "./agregados";

function proveedor(cambios: Partial<Proveedor> & Pick<Proveedor, "id">): Proveedor {
  return {
    nombre: "Proveedor",
    rfc: "PRO200115P01",
    diasCredito: 30,
    esContratista: false,
    partidasObra: [],
    activo: true,
    creadoEn: "2025-06-10T09:00:00",
    actualizadoEn: "2025-06-10T09:00:00",
    ...cambios,
  };
}

const PADRON = [
  proveedor({
    id: "prov-0001",
    esContratista: true,
    partidasObra: ["MUROS", "ACABADOS"],
  }),
  proveedor({ id: "prov-0002", cuentaBancaria: "012180001234567891", banco: "BBVA" }),
  proveedor({
    id: "prov-0003",
    esContratista: true,
    partidasObra: ["TECHOS"],
    activo: false,
  }),
  proveedor({ id: "prov-0004", activo: false, cuentaBancaria: "072180001234567891" }),
];

describe("filtrarProveedores", () => {
  it("filtra por tipo, estado y partida", () => {
    const ids = (filtrados: Proveedor[]) => filtrados.map((p) => p.id);
    expect(
      ids(filtrarProveedores(PADRON, { tipo: "contratistas", estado: "todos" })),
    ).toEqual(["prov-0001", "prov-0003"]);
    expect(
      ids(filtrarProveedores(PADRON, { tipo: "proveedores", estado: "activos" })),
    ).toEqual(["prov-0002"]);
    expect(
      ids(
        filtrarProveedores(PADRON, { tipo: "todos", estado: "todos", partida: "TECHOS" }),
      ),
    ).toEqual(["prov-0003"]);
  });
});

describe("conteoPorTipo", () => {
  it("separa proveedores y contratistas", () => {
    expect(conteoPorTipo(PADRON)).toEqual({ todos: 4, proveedores: 2, contratistas: 2 });
  });
});

describe("kpisProveedores", () => {
  it("cuenta solo los activos", () => {
    expect(kpisProveedores(PADRON)).toEqual({
      activos: 2,
      contratistas: 1,
      conDatosBancarios: 1,
    });
  });
});

describe("partidasEnCelda", () => {
  it("muestra dos partidas y cuenta el resto", () => {
    expect(partidasEnCelda(["MUROS", "ACABADOS", "TECHOS", "ESTRUCTURA"])).toEqual({
      visibles: ["MUROS", "ACABADOS"],
      restantes: 2,
    });
    expect(partidasEnCelda(["MUROS"])).toEqual({ visibles: ["MUROS"], restantes: 0 });
  });
});
