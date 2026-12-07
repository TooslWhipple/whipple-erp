import { describe, expect, it } from "vitest";

import {
  ETIQUETA_PARTIDA,
  ETIQUETA_UNIDAD,
  PARTIDAS_OBRA,
  UNIDADES,
  claveEnUso,
  proveedoresDePartida,
  rfcEnUso,
} from "./reglas";
import type { Producto, Proveedor } from "./tipos";

const MOMENTO = "2026-12-07T09:00:00";

function proveedor(cambios: Partial<Proveedor> & Pick<Proveedor, "id">): Proveedor {
  return {
    nombre: "Proveedor",
    rfc: "PRO200115P01",
    diasCredito: 30,
    esContratista: true,
    partidasObra: ["MUROS"],
    activo: true,
    creadoEn: MOMENTO,
    actualizadoEn: MOMENTO,
    ...cambios,
  };
}

function producto(id: string, clave: string): Producto {
  return {
    id,
    clave,
    descripcion: "Cemento",
    tipo: "PRODUCTO",
    unidad: "PZA",
    precioVenta: 300,
    costo: 245,
    moneda: "MXN",
    tasaIva: 0.16,
    inventariable: true,
    activo: true,
    creadoEn: MOMENTO,
    actualizadoEn: MOMENTO,
  };
}

describe("rfcEnUso", () => {
  const padron = [
    { id: "cli-0001", rfc: "DIC200115C01" },
    { id: "cli-0002", rfc: "GIV190301C02" },
  ];

  it("detecta un RFC repetido sin importar mayúsculas ni espacios", () => {
    expect(rfcEnUso(" dic200115c01 ", padron)).toBe(true);
  });

  it("no cuenta el RFC del propio registro", () => {
    expect(rfcEnUso("DIC200115C01", padron, "cli-0001")).toBe(false);
  });

  it("un RFC nuevo no está en uso", () => {
    expect(rfcEnUso("NUE200115C99", padron)).toBe(false);
  });
});

describe("claveEnUso", () => {
  const productos = [producto("prod-0001", "MAT-001"), producto("prod-0002", "SRV-001")];

  it("detecta una clave repetida sin importar mayúsculas", () => {
    expect(claveEnUso("mat-001 ", productos)).toBe(true);
  });

  it("no cuenta la clave del propio producto", () => {
    expect(claveEnUso("MAT-001", productos, "prod-0001")).toBe(false);
  });
});

describe("proveedoresDePartida", () => {
  it("solo devuelve contratistas activos con esa partida", () => {
    const padron = [
      proveedor({ id: "prov-0001" }),
      proveedor({ id: "prov-0002", activo: false }),
      proveedor({ id: "prov-0003", esContratista: false }),
      proveedor({ id: "prov-0004", partidasObra: ["TECHOS"] }),
    ];
    expect(proveedoresDePartida(padron, "MUROS").map((p) => p.id)).toEqual(["prov-0001"]);
  });
});

describe("catálogos de etiquetas", () => {
  it("hay una etiqueta por partida y por unidad", () => {
    expect(PARTIDAS_OBRA.every((partida) => ETIQUETA_PARTIDA[partida])).toBe(true);
    expect(UNIDADES).toEqual(["PZA", "M2", "M3", "ML", "KG", "LOTE", "SERVICIO", "HORA"]);
    expect(UNIDADES.every((unidad) => ETIQUETA_UNIDAD[unidad])).toBe(true);
  });
});
