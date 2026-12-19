import { describe, expect, it } from "vitest";

import type { ReglaActualizacion } from "../dominio/tipos";
import {
  esquemaMeta,
  esquemaPrecioLista,
  esquemaPrecioMinimo,
  esquemaRechazo,
  esquemaRegla,
  formularioDeRegla,
  reglaDeFormulario,
} from "./esquemas";

describe("regla", () => {
  it("ida y vuelta conserva la regla de cada tipo", () => {
    const reglas: ReglaActualizacion[] = [
      { tipo: "INPC", cuando: "ENERO", modo: "AUTOMATICO" },
      { tipo: "INPC_PTS", puntos: 2, cuando: "ANIVERSARIO", modo: "SEMIAUTOMATICO" },
      { tipo: "VALOR_FIJO", porcentajeFijo: 4.5, cuando: "ENERO", modo: "AUTOMATICO" },
    ];
    for (const regla of reglas) {
      expect(reglaDeFormulario(esquemaRegla.parse(formularioDeRegla(regla)))).toEqual(
        regla,
      );
    }
  });

  it("solo valida el parámetro del tipo elegido", () => {
    const base = formularioDeRegla({ tipo: "INPC", cuando: "ENERO", modo: "AUTOMATICO" });
    expect(esquemaRegla.safeParse({ ...base, porcentajeFijo: 0 }).success).toBe(true);
    const resultado = esquemaRegla.safeParse({
      ...base,
      tipo: "VALOR_FIJO",
      porcentajeFijo: 0,
    });
    expect(resultado.success).toBe(false);
    expect(resultado.error?.issues[0].path).toEqual(["porcentajeFijo"]);
    expect(
      esquemaRegla.safeParse({ ...base, tipo: "INPC_PTS", puntos: 12 }).error?.issues[0]
        .path,
    ).toEqual(["puntos"]);
  });
});

describe("precios, meta y rechazo", () => {
  it("la lista no baja del mínimo; igual al mínimo sí", () => {
    expect(esquemaPrecioLista(9_000).safeParse({ precio: 8_999 }).success).toBe(false);
    expect(esquemaPrecioLista(9_000).safeParse({ precio: 9_000 }).success).toBe(true);
  });

  it("el mínimo no pasa de la lista y exige motivo", () => {
    const esquema = esquemaPrecioMinimo(10_000);
    expect(esquema.safeParse({ minimo: 10_001, motivo: "Ajuste" }).success).toBe(false);
    expect(esquema.safeParse({ minimo: 9_500, motivo: "  " }).success).toBe(false);
    expect(esquema.parse({ minimo: 10_000, motivo: " Ajuste " }).motivo).toBe("Ajuste");
  });

  it("la meta va de 50 a 120 y el rechazo exige comentario", () => {
    expect(esquemaMeta.safeParse({ meta: 49 }).success).toBe(false);
    expect(esquemaMeta.safeParse({ meta: 120 }).success).toBe(true);
    expect(esquemaRechazo.safeParse({ comentario: " " }).success).toBe(false);
  });
});
