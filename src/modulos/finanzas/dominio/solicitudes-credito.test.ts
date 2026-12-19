import { describe, expect, it } from "vitest";

import {
  errorDeMontoAprobado,
  faltantesParaEnviar,
  lineaSugerida,
  motivoParaNoAceptar,
  plazoSugerido,
  simularValidacion,
  transicionValida,
} from "./solicitudes-credito";

const COMPLETA = {
  nombre: "Ferretería La Esquina",
  telefono: "8112345678",
  domicilio: "Av. Constitución 100, Monterrey",
  rfc: "FES120315AB1",
  ventasMensuales: 80_000,
};

describe("solicitudes de crédito", () => {
  it("con ventas de 80 000 y score 720 la línea sugerida es 160 000 a 45 días", () => {
    expect(lineaSugerida(720, 80_000)).toBe(160_000);
    expect(plazoSugerido(720)).toBe(45);
  });

  it("con score 480 la línea es 0 y no se puede aceptar", () => {
    expect(lineaSugerida(480, 80_000)).toBe(0);
    expect(plazoSugerido(480)).toBe(0);
    expect(motivoParaNoAceptar({ estado: "PENDIENTE", lineaSugerida: 0 })).toContain(
      "recomienda rechazar",
    );
    expect(motivoParaNoAceptar({ estado: "PENDIENTE", lineaSugerida: 160_000 })).toBe(
      undefined,
    );
  });

  it("la línea se acota entre 10 000 y 1 000 000 y se redondea a 5 000", () => {
    expect(lineaSugerida(560, 3_000)).toBe(10_000);
    expect(lineaSugerida(800, 900_000)).toBe(1_000_000);
    expect(lineaSugerida(650, 41_000)).toBe(60_000);
  });

  it("la validación simulada es la misma para el mismo RFC", () => {
    const una = simularValidacion("fes120315ab1");
    expect(simularValidacion("FES120315AB1")).toEqual(una);
    expect(una.score).toBeGreaterThanOrEqual(450);
    expect(una.score).toBeLessThanOrEqual(850);
    expect(una.rfc).toBe("APRUEBA");
    expect(simularValidacion("NO-ES-RFC").rfc).toBe("REVISAR");
  });

  it("sin teléfono o con RFC inválido no se puede enviar", () => {
    expect(faltantesParaEnviar(COMPLETA)).toEqual([]);
    expect(faltantesParaEnviar({ ...COMPLETA, telefono: "" })).toEqual(["Teléfono"]);
    expect(faltantesParaEnviar({ ...COMPLETA, rfc: "ABC" })).toEqual(["RFC válido"]);
  });

  it("de ACEPTADA no se vuelve a PENDIENTE", () => {
    expect(transicionValida("BORRADOR", "PENDIENTE")).toBe(true);
    expect(transicionValida("PENDIENTE", "ACEPTADA")).toBe(true);
    expect(transicionValida("ACEPTADA", "PENDIENTE")).toBe(false);
  });

  it("un monto aprobado de 5 000 o de 2 000 000 es error", () => {
    expect(errorDeMontoAprobado(5_000)).not.toBeNull();
    expect(errorDeMontoAprobado(2_000_000)).not.toBeNull();
    expect(errorDeMontoAprobado(160_000)).toBeNull();
  });
});
