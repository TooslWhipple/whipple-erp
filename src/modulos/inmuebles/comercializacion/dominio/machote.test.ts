import { describe, expect, it } from "vitest";

import { crearContrato, crearLocal, crearPlaza } from "../../dominio/fixtures";
import {
  MACHOTE_ARRENDAMIENTO,
  montoEnLetra,
  pintarMachote,
  segmentosConFaltantes,
  valoresDelMachote,
} from "./machote";

const DATOS = {
  contrato: crearContrato({ folio: "CTR-2026-0007", rentaMensual: 18_740.5 }),
  local: crearLocal(),
  plaza: crearPlaza(),
  arrendatario: { nombre: "Comercializadora Uno", rfc: "CUN190101AB1" },
  arrendador: { razonSocial: "Grupo Demo, S.A. de C.V.", rfc: "GDE190101AA1" },
};

describe("machote del contrato", () => {
  it("tiene nueve cláusulas y no menciona a ningún cliente real", () => {
    const pintado = pintarMachote(MACHOTE_ARRENDAMIENTO, valoresDelMachote(DATOS));
    expect(pintado.clausulas).toHaveLength(9);
    expect(pintado.clausulas.map((c) => c.ordinal).at(-1)).toBe("Novena");
    expect(JSON.stringify(MACHOTE_ARRENDAMIENTO)).not.toMatch(/finco/i);
  });

  it("con todos los datos no queda ninguna variable sin valor y nombra al arrendador", () => {
    const pintado = pintarMachote(MACHOTE_ARRENDAMIENTO, valoresDelMachote(DATOS));
    expect(pintado.faltantes).toEqual([]);
    const proemio = pintado.proemio.map((s) => s.texto).join("");
    expect(proemio).toContain("Grupo Demo, S.A. de C.V.");
    expect(proemio).toContain("CTR-2026-0007");
  });

  it("una variable sin valor queda marcada en la hoja", () => {
    const pintado = pintarMachote(
      MACHOTE_ARRENDAMIENTO,
      valoresDelMachote({ ...DATOS, arrendatario: undefined }),
    );
    expect(pintado.faltantes).toEqual(["arrendatario", "rfc"]);
    expect(pintado.proemio).toContainEqual({ texto: "{{rfc}}", faltante: true });
    expect(pintado.firmas[1].nombre).toEqual([
      { texto: "{{arrendatario}}", faltante: true },
    ]);
  });

  it("parte el texto alrededor de cada variable faltante", () => {
    expect(segmentosConFaltantes("Hola {{a}} y {{b}}.", ["b", "a"])).toEqual([
      { texto: "Hola ", faltante: false },
      { texto: "{{a}}", faltante: true },
      { texto: " y ", faltante: false },
      { texto: "{{b}}", faltante: true },
      { texto: ".", faltante: false },
    ]);
  });
});

describe("monto en letra", () => {
  it("18740.5 sale en letra con 50/100", () => {
    expect(montoEnLetra(18_740.5)).toBe(
      "dieciocho mil setecientos cuarenta pesos 50/100 M.N.",
    );
  });

  it("respeta el apócope, el singular y los millones exactos", () => {
    expect(montoEnLetra(1)).toBe("un peso 00/100 M.N.");
    expect(montoEnLetra(21_000)).toBe("veintiún mil pesos 00/100 M.N.");
    expect(montoEnLetra(100)).toBe("cien pesos 00/100 M.N.");
    expect(montoEnLetra(2_000_000)).toBe("dos millones de pesos 00/100 M.N.");
  });
});
