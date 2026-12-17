import { describe, expect, it } from "vitest";

import { semillaRutas, semillaUnidades } from "../datos/semillas";
import { modeloMonitor } from "./agregados";

const HOY = "2026-12-16";

describe("modeloMonitor", () => {
  const rutasDeHoy = semillaRutas(HOY).filter(
    (r) => r.fecha === HOY && r.sucursalId === "suc-001",
  );
  const unidades = semillaUnidades(HOY).filter((u) => u.sucursalId === "suc-001");
  const soloReparto = rutasDeHoy.filter((r) => r.tipo === "REPARTO");

  it("ignora las rutas de visitas", () => {
    expect(rutasDeHoy.some((r) => r.tipo === "VISITAS")).toBe(true);
    expect(modeloMonitor({ unidades, rutas: rutasDeHoy }).resumen).toEqual(
      modeloMonitor({ unidades, rutas: soloReparto }).resumen,
    );
  });

  it("con cuatro rutas del día dice 4 en operación y marca la que está en riesgo", () => {
    expect(soloReparto).toHaveLength(4);
    const modelo = modeloMonitor({ unidades, rutas: rutasDeHoy });
    expect(modelo.resumen.enOperacion).toBe(4);
    const u03 = modelo.filas.find((f) => f.clave === "U-03");
    expect(modelo.resumen.enRiesgo).toEqual([u03?.ruta?.id]);
    expect(u03?.vista.seguimiento?.texto).toMatch(/^ETA \d\d:\d\d$/);
    expect(u03?.vista.seguimiento?.tono).toBe("ambar");
    expect(u03?.desfase).toBe(25);
    const u05 = modelo.filas.find((f) => f.clave === "U-05");
    expect(u05?.vista.seguimiento).toEqual({ texto: "Sale 12:10", tono: "azul" });
    expect(modelo.pines.filter((p) => !p.id.startsWith("base:"))).toHaveLength(4);
  });

  it("sin rutas devuelve listas vacías", () => {
    const modelo = modeloMonitor({ unidades, rutas: [] });
    expect(modelo.filas).toEqual([]);
    expect(modelo.pines).toEqual([]);
    expect(modelo.resumen.enOperacion).toBe(0);
  });
});
