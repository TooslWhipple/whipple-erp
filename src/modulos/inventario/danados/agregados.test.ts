import { describe, expect, it } from "vitest";

import { PESTANAS_DANO } from "../dominio/danos";
import { unDano } from "../dominio/fixtures";
import {
  buscarDanos,
  conteoPorPestana,
  filasDeDanos,
  indicadoresDanos,
  type NombresDeDanos,
} from "./agregados";

const NOMBRES: NombresDeDanos = {
  productos: new Map([
    ["prod-1", { descripcion: "Varilla corrugada", precioVenta: 150 }],
    ["prod-2", { descripcion: "Cemento gris", precioVenta: 300 }],
  ]),
  proveedores: new Map([["prov-1", "Aceros del Norte"]]),
  usuarios: new Map([["usr-1", "Daniela Montemayor"]]),
  sucursales: new Map([["suc-001", "Matriz Monterrey"]]),
};

const DANOS = [
  unDano({ id: "a", folio: "DAN-2026-0001", proveedorId: "prov-1" }),
  unDano({
    id: "b",
    folio: "DAN-2026-0002",
    productoId: "prod-2",
    cantidad: 2,
    costoUnitario: 200,
    estatus: "REALIZANDO",
    disposicion: "REPARACION_INTERNA",
    creadoEn: "2026-12-02T09:00:00-06:00",
  }),
  unDano({
    id: "c",
    folio: "DAN-2026-0003",
    estatus: "FINALIZADA",
    disposicion: "REPARACION_INTERNA",
  }),
  unDano({ id: "d", folio: "DAN-2026-0004", estatus: "CANCELADA", cantidad: 10 }),
];

describe("tabla de mercancía dañada", () => {
  it("los contadores por pestaña suman el total", () => {
    const conteo = conteoPorPestana(DANOS);
    expect(conteo.TODOS).toBe(4);
    const suma = PESTANAS_DANO.filter((p) => p !== "TODOS").reduce(
      (total, p) => total + conteo[p],
      0,
    );
    expect(suma).toBe(conteo.TODOS);
  });

  it("las tarjetas no cuentan los cancelados", () => {
    expect(indicadoresDanos(DANOS, NOMBRES.productos)).toEqual({
      articulos: 3 + 2 + 3,
      costo: 300 + 400 + 300,
      valor: 450 + 600 + 450,
    });
  });

  it("la búsqueda por producto o folio deja solo las filas que corresponden", () => {
    const filas = filasDeDanos(DANOS, NOMBRES, "2026-12-03T09:00:00-06:00");
    expect(buscarDanos(filas, "cemento").map((f) => f.dano.id)).toEqual(["b"]);
    expect(buscarDanos(filas, "dan-2026-0003").map((f) => f.dano.id)).toEqual(["c"]);
    expect(buscarDanos(filas, "aceros").map((f) => f.dano.id)).toEqual(["a"]);
    expect(buscarDanos(filas, "  ")).toHaveLength(4);
  });

  it("las filas llevan los nombres, el estado del cargo y el tiempo, de la más reciente a la más vieja", () => {
    const [primera] = filasDeDanos(DANOS, NOMBRES, "2026-12-03T09:00:00-06:00");
    expect(primera).toMatchObject({
      sucursal: "Matriz Monterrey",
      producto: "Cemento gris",
      registradoPor: "Daniela Montemayor",
      proveedor: undefined,
      estadoCargo: "SIN_CARGO",
      tiempo: { dias: 1, horas: 0, minutos: 0 },
    });
  });
});
