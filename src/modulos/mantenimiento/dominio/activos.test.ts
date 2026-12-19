import { describe, expect, it } from "vitest";

import {
  activosDelRecall,
  buscarPorSerie,
  cuerpoDeAvisoRecall,
  historialDeActivo,
  repartirRecall,
} from "./activos";
import { crearActivo, crearIngreso, crearOrden, crearSede } from "./fixtures";

const activos = [
  crearActivo({
    id: "a1",
    serie: "GEN-2023-0001",
    fechaCompra: "2023-02-10",
    proveedorId: "prv-1",
  }),
  crearActivo({
    id: "a2",
    serie: "GEN-2023-0002",
    fechaCompra: "2023-08-01",
    proveedorId: "prv-1",
  }),
  crearActivo({
    id: "a3",
    serie: "CMP-2024-0001",
    fechaCompra: "2024-01-15",
    proveedorId: "prv-1",
  }),
  crearActivo({
    id: "a4",
    serie: "gen-2024-0003",
    fechaCompra: "2024-05-20",
    proveedorId: "prv-2",
  }),
];

describe("búsqueda por serie", () => {
  it("exige tres caracteres", () => {
    expect(buscarPorSerie(activos, "ge")).toBeNull();
    expect(buscarPorSerie(activos, "  g  ")).toBeNull();
  });

  it("busca por coincidencia parcial sin distinguir mayúsculas", () => {
    expect(buscarPorSerie(activos, "gen")?.map((a) => a.id)).toEqual(["a1", "a2", "a4"]);
    expect(buscarPorSerie(activos, "2024-000")?.map((a) => a.id)).toEqual(["a3", "a4"]);
    expect(buscarPorSerie(activos, "XYZ")).toEqual([]);
  });
});

describe("historial de un activo", () => {
  it("junta movimientos, ingresos con diagnóstico y salida, y órdenes, del más reciente al más antiguo", () => {
    const activo = crearActivo({
      movimientos: [
        {
          fecha: "2026-01-05",
          de: { tipo: "ALMACEN", id: "sed-a", nombre: "Almacén A" },
          a: { tipo: "OBRA", id: "pry-1", nombre: "Obra 1" },
          motivo: "Renta",
        },
      ],
    });
    const ingresos = [
      crearIngreso({
        fechaEntrada: "2026-03-01",
        diagnostico: "Inyectores",
        fechaDiagnostico: "2026-03-03",
        fechaSalida: "2026-03-20",
      }),
      crearIngreso({ id: "itl-2", activoId: "otro", fechaEntrada: "2026-04-01" }),
    ];
    const ordenes = [
      crearOrden({
        activoId: "act-1",
        fechaProgramada: "2026-03-05",
        estatus: "FINALIZADA",
        fechaFin: "2026-03-18",
      }),
      crearOrden({ id: "omt-2", activoId: "otro" }),
    ];
    const historial = historialDeActivo(activo, ingresos, ordenes, [crearSede()]);
    expect(historial.map((e) => [e.fecha, e.titulo])).toEqual([
      ["2026-03-20", "Salió de Taller T"],
      ["2026-03-18", "OM-2026-0001 · Correctivo"],
      ["2026-03-03", "Diagnóstico"],
      ["2026-03-01", "Ingresó a Taller T"],
      ["2026-01-05", "Almacén · Almacén A → Obra · Obra 1"],
    ]);
  });
});

describe("recall", () => {
  const sedes = [
    crearSede({ id: "sed-t", nombre: "Taller T" }),
    crearSede({ id: "sed-a", nombre: "Almacén A", tipo: "ALMACEN" }),
  ];

  it("sin criterios no afecta a nada", () => {
    expect(activosDelRecall(activos, {})).toEqual([]);
    expect(activosDelRecall(activos, { prefijoSerie: "  " })).toEqual([]);
  });

  it("filtra por proveedor, rango de fecha de compra y prefijo de serie", () => {
    expect(
      activosDelRecall(activos, {
        proveedorId: "prv-1",
        compraDesde: "2023-01-01",
        compraHasta: "2023-12-31",
      }).map((a) => a.id),
    ).toEqual(["a1", "a2"]);
    expect(activosDelRecall(activos, { prefijoSerie: "GEN-" }).map((a) => a.id)).toEqual([
      "a1",
      "a2",
      "a4",
    ]);
  });

  it("reparte los afectados por sede y deja aparte los de cliente u obra", () => {
    const afectados = [
      crearActivo({ id: "x1", serie: "S1" }),
      crearActivo({
        id: "x2",
        serie: "S2",
        ubicacion: { tipo: "TALLER", id: "sed-t", nombre: "Taller T" },
      }),
      crearActivo({ id: "x3", serie: "S3" }),
      crearActivo({
        id: "x4",
        serie: "S4",
        ubicacion: { tipo: "CLIENTE", id: "cli-1", nombre: "Cliente" },
      }),
      crearActivo({
        id: "x5",
        serie: "S5",
        ubicacion: { tipo: "OBRA", id: "pry-1", nombre: "Obra" },
      }),
    ];
    const reparto = repartirRecall(afectados, sedes);
    expect(
      reparto.porSede.map((g) => [g.sede.id, g.activos.map((a) => a.serie)]),
    ).toEqual([
      ["sed-a", ["S1", "S3"]],
      ["sed-t", ["S2"]],
    ]);
    expect(reparto.sinAviso.map((a) => a.serie)).toEqual(["S4", "S5"]);
  });

  it("un activo en una sede que no existe es un error de datos", () => {
    const perdido = crearActivo({
      ubicacion: { tipo: "ALMACEN", id: "sed-x", nombre: "?" },
    });
    expect(() => repartirRecall([perdido], sedes)).toThrow(/Sede desconocid/);
  });

  it("el aviso nombra la sede y las series que le tocan", () => {
    expect(cuerpoDeAvisoRecall("Válvulas", crearSede(), ["S1", "S2"])).toMatch(
      /Taller T hay 2 equipos afectados: S1, S2/,
    );
  });
});
