import { describe, expect, it } from "vitest";

import { armarConInventario, equiposPorEstatus, tarjetasDeRenta } from "./armables";
import { crearActivo, crearTipo } from "./fixtures";
import type { Activo } from "./tipos";

const HOY = "2026-12-13";
const COMPONENTES = [
  { clave: "cilindro", nombre: "Cilindro" },
  { clave: "regulador", nombre: "Regulador" },
  { clave: "reductor", nombre: "Reductor" },
];
const BUCEO = crearTipo({
  clave: "EQB",
  nombre: "Equipo de buceo",
  familia: "CILINDROS",
  componentes: COMPONENTES,
});

function piezas(componenteClave: string, zona: string, cuantas: number): Activo[] {
  return Array.from({ length: cuantas }, (_, i) =>
    crearActivo({
      id: `${componenteClave}-${zona}-${i}`,
      serie: `${componenteClave}-${zona}-${i}`,
      tipoClave: "EQB",
      componenteClave,
      zona,
    }),
  );
}

describe("armables con el inventario", () => {
  it("con 352 cilindros, 212 reguladores y 212 reductores salen 212 armables, 140 piezas sueltas y limitan reguladores y reductores", () => {
    const armado = armarConInventario(COMPONENTES, {
      cilindro: 352,
      regulador: 212,
      reductor: 212,
    });
    expect(armado.armables).toBe(212);
    expect(armado.sueltas).toBe(140);
    expect(armado.limita).toEqual(["regulador", "reductor"]);
    expect(armado.piezas.map((p) => p.sueltas)).toEqual([140, 0, 0]);
  });

  it("una pieza que falta deja cero armables y limita ella sola", () => {
    const armado = armarConInventario(COMPONENTES, { cilindro: 5, regulador: 3 });
    expect(armado.armables).toBe(0);
    expect(armado.sueltas).toBe(8);
    expect(armado.limita).toEqual(["reductor"]);
  });

  it("por zona y en total; el limitante total varía si las zonas no coinciden", () => {
    const activos = [
      ...piezas("cilindro", "Norte", 6),
      ...piezas("regulador", "Norte", 4),
      ...piezas("reductor", "Norte", 5),
      ...piezas("cilindro", "Sur", 2),
      ...piezas("regulador", "Sur", 3),
      ...piezas("reductor", "Sur", 3),
      crearActivo({
        id: "x",
        tipoClave: "EQB",
        componenteClave: "cilindro",
        zona: "Sur",
        estatus: "OPERANDO",
      }),
    ];
    const { zonas, total } = tarjetasDeRenta(BUCEO, activos, "ARMABLES", HOY);
    expect(zonas.map((z) => [z.zona, z.armado?.armables, z.armado?.limita])).toEqual([
      ["Norte", 4, ["regulador"]],
      ["Sur", 2, ["cilindro"]],
    ]);
    expect(total.armado?.armables).toBe(6);
    expect(total.armado?.sueltas).toBe(3 + 2);
    expect(total.armado?.limitaTotal).toBe("VARIA");
  });

  it("los otros modos cuentan solo equipos completos, sin armado", () => {
    const activos = [
      ...piezas("cilindro", "Norte", 3),
      crearActivo({ id: "e1", tipoClave: "EQB", certificacionHasta: "2027-01-01" }),
      crearActivo({ id: "e2", tipoClave: "EQB", certificacionHasta: "2026-12-01" }),
      crearActivo({
        id: "e3",
        tipoClave: "EQB",
        estatus: "OPERANDO",
        ubicacion: { tipo: "OBRA", id: "pry-1", nombre: "Obra" },
      }),
      crearActivo({ id: "e4", tipoClave: "EQB", estatus: "POR_DIAGNOSTICAR" }),
    ];
    const conteo = (modo: "LISTOS" | "OPERANDO" | "MANTENIMIENTO") =>
      tarjetasDeRenta(BUCEO, activos, modo, HOY);
    expect(conteo("LISTOS").total).toEqual({ equipos: 1 });
    expect(conteo("OPERANDO").total).toEqual({ equipos: 1 });
    expect(conteo("MANTENIMIENTO").zonas).toEqual([{ zona: "Norte", equipos: 1 }]);
  });

  it("un tipo sin componentes solo cuenta sus equipos", () => {
    const generador = crearTipo();
    const { zonas, total } = tarjetasDeRenta(generador, [crearActivo()], "ARMABLES", HOY);
    expect(zonas).toEqual([{ zona: "Norte", equipos: 1 }]);
    expect(total).toEqual({ equipos: 1 });
  });
});

describe("equipos por estatus", () => {
  it("cuenta solo equipos completos, con su porcentaje del total", () => {
    const activos = [
      crearActivo({ id: "a" }),
      crearActivo({ id: "b", estatus: "OPERANDO" }),
      crearActivo({ id: "c", estatus: "OPERANDO" }),
      crearActivo({ id: "d", estatus: "EN_TALLER" }),
      crearActivo({ id: "p", componenteClave: "cilindro" }),
    ];
    const porEstatus = equiposPorEstatus(activos);
    expect(porEstatus.find((e) => e.estatus === "OPERANDO")).toEqual({
      estatus: "OPERANDO",
      equipos: 2,
      fraccion: 0.5,
    });
    expect(porEstatus.reduce((suma, e) => suma + e.equipos, 0)).toBe(4);
  });
});
