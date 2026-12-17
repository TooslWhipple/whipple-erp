import { describe, expect, it } from "vitest";

import { crearServicio } from "./dominio/fixtures";
import {
  esquemaCancelacion,
  esquemaRecoleccion,
  esquemaServicio,
  formularioDeRecoleccion,
  formularioDeServicio,
} from "./esquemas";

const mensajes = (resultado: {
  success: boolean;
  error?: { issues: { message: string }[] };
}) => resultado.error?.issues.map((i) => i.message) ?? [];

describe("esquemaServicio", () => {
  const valido = {
    ...formularioDeServicio("cli-0002", "2026-12-07"),
    tiposDeResiduo: ["carton"],
  };

  it("admite un servicio con cliente, fecha y un tipo", () => {
    expect(esquemaServicio.safeParse(valido).success).toBe(true);
  });

  it("sin tipos de residuo o con fecha vacía se rechaza con su mensaje", () => {
    expect(
      mensajes(esquemaServicio.safeParse({ ...valido, tiposDeResiduo: [] })),
    ).toEqual(["Elige al menos un tipo de residuo."]);
    expect(mensajes(esquemaServicio.safeParse({ ...valido, fecha: "" }))).toEqual([
      "Elige la fecha del servicio.",
    ]);
  });

  it("las notas de más de 300 caracteres se rechazan", () => {
    expect(esquemaServicio.safeParse({ ...valido, notas: "x".repeat(300) }).success).toBe(
      true,
    );
    expect(
      mensajes(esquemaServicio.safeParse({ ...valido, notas: "x".repeat(301) })),
    ).toEqual(["Hasta 300 caracteres."]);
  });
});

describe("esquemaRecoleccion", () => {
  const servicio = crearServicio({ tiposDeResiduo: ["carton", "basura", "solventes"] });

  it("solo se piden los tipos programados", () => {
    expect(formularioDeRecoleccion(servicio).kilos.map((k) => k.tipo)).toEqual([
      "carton",
      "basura",
      "solventes",
    ]);
  });

  it("con todos los kilos en cero o con texto se rechaza", () => {
    expect(
      mensajes(esquemaRecoleccion.safeParse(formularioDeRecoleccion(servicio))),
    ).toEqual(["Captura los kilos de al menos un tipo de residuo."]);
    const conTexto = { kilos: [{ tipo: "carton", kg: Number("diez") }] };
    expect(mensajes(esquemaRecoleccion.safeParse(conTexto))).toContain(
      "Escribe los kilos en número.",
    );
    expect(
      esquemaRecoleccion.safeParse({ kilos: [{ tipo: "carton", kg: "10" }] }).success,
    ).toBe(false);
  });

  it("con un solo tipo de varios programados con kilos se admite", () => {
    const valores = formularioDeRecoleccion(servicio);
    valores.kilos[1].kg = 85;
    expect(esquemaRecoleccion.safeParse(valores).success).toBe(true);
  });

  it("los kilos negativos se rechazan", () => {
    expect(
      mensajes(esquemaRecoleccion.safeParse({ kilos: [{ tipo: "carton", kg: -1 }] })),
    ).toContain("Los kilos no pueden ser negativos.");
  });
});

describe("esquemaCancelacion", () => {
  it("un motivo vacío o de solo espacios se rechaza", () => {
    expect(mensajes(esquemaCancelacion.safeParse({ motivo: "" }))).toEqual([
      "Escribe el motivo de la cancelación.",
    ]);
    expect(mensajes(esquemaCancelacion.safeParse({ motivo: "   " }))).toEqual([
      "Escribe el motivo de la cancelación.",
    ]);
    expect(esquemaCancelacion.parse({ motivo: "  Cliente cerrado " }).motivo).toBe(
      "Cliente cerrado",
    );
  });
});
