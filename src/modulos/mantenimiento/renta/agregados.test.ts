import { describe, expect, it } from "vitest";

import { crearActivo, crearTipo } from "../dominio/fixtures";
import type { Activo } from "../dominio/tipos";
import { tiposDeRenta, vistaDeRenta } from "./agregados";

const HOY = "2026-12-13";
const BUCEO = crearTipo({
  id: "teq-2",
  clave: "EQB",
  nombre: "Equipo de buceo",
  familia: "CILINDROS",
  componentes: [
    { clave: "cilindro", nombre: "Cilindro" },
    { clave: "regulador", nombre: "Regulador" },
  ],
});

function piezas(clave: string, zona: string, cuantas: number): Activo[] {
  return Array.from({ length: cuantas }, (_, i) =>
    crearActivo({
      id: `${clave}-${zona}-${i}`,
      tipoClave: "EQB",
      componenteClave: clave,
      zona,
    }),
  );
}

describe("equipos en renta", () => {
  it("el total de zonas es la suma de armables y de piezas sueltas de cada zona", () => {
    const activos = [
      ...piezas("cilindro", "Norte", 9),
      ...piezas("regulador", "Norte", 5),
      ...piezas("cilindro", "Sur", 2),
      ...piezas("regulador", "Sur", 7),
      ...piezas("cilindro", "Centro", 4),
      ...piezas("regulador", "Centro", 4),
    ];
    const { zonas, total } = vistaDeRenta(
      [crearTipo(), BUCEO],
      activos,
      "EQB",
      "ARMABLES",
      HOY,
    );
    const armables = zonas.reduce((suma, z) => suma + (z.armado?.armables ?? 0), 0);
    const sueltas = zonas.reduce((suma, z) => suma + (z.armado?.sueltas ?? 0), 0);
    expect(armables).toBe(5 + 2 + 4);
    expect(sueltas).toBe(4 + 5 + 0);
    expect(total.armado?.armables).toBe(armables);
    expect(total.armado?.sueltas).toBe(sueltas);
    expect(total.armado?.piezas.map((p) => [p.clave, p.disponibles])).toEqual([
      ["cilindro", 15],
      ["regulador", 16],
    ]);
  });

  it("los tipos armables van primero", () => {
    expect(tiposDeRenta([crearTipo(), BUCEO]).map((t) => t.clave)).toEqual([
      "EQB",
      "GEN",
    ]);
  });
});
