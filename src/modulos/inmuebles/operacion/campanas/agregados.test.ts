import { describe, expect, it } from "vitest";

import { crearCotizacion } from "../../comercializacion/dominio/fixtures";
import { crearContrato } from "../../dominio/fixtures";
import type { Campana } from "../dominio/tipos";
import {
  SIN_DATO,
  filasDeCampanas,
  hayGanados,
  textoDeConversion,
  textoDeCosto,
} from "./agregados";

function campana(id: string, nombre: string, inversion = 10_000): Campana {
  return {
    id,
    sucursalId: "suc-001",
    creadoEn: "2026-10-01T09:00:00-06:00",
    actualizadoEn: "2026-10-01T09:00:00-06:00",
    nombre,
    canal: "REDES",
    inicio: "2026-10-01",
    inversion,
  };
}

const aProspecto = (id: string, campanaId: string) =>
  crearCotizacion({
    id,
    estado: "CONTRATO_GENERADO",
    destinatario: {
      tipo: "PROSPECTO",
      prospecto: { nombre: "Prospecto", tipoPersona: "MORAL", campanaId },
    },
  });

describe("filasDeCampanas", () => {
  it("ordena por renta cerrada y da «Sin dato» con divisor cero", () => {
    const filas = filasDeCampanas(
      [campana("cmp-1", "Alfa"), campana("cmp-2", "Beta"), campana("cmp-3", "Gama")],
      [aProspecto("cre-1", "cmp-2"), aProspecto("cre-2", "cmp-3")],
      [
        crearContrato({ id: "ctr-1", cotizacionId: "cre-1", rentaMensual: 5_000 }),
        crearContrato({ id: "ctr-2", cotizacionId: "cre-2", rentaMensual: 9_000 }),
      ],
    );
    expect(filas.map((f) => f.campana.id)).toEqual(["cmp-3", "cmp-2", "cmp-1"]);
    const sinProspectos = filas[2].indicadores;
    expect(textoDeConversion(sinProspectos.conversion)).toBe(SIN_DATO);
    expect(textoDeCosto(sinProspectos.costoPorProspecto)).toBe(SIN_DATO);
    expect(textoDeCosto(sinProspectos.costoPorContrato)).toBe(SIN_DATO);
    expect(textoDeConversion(filas[0].indicadores.conversion)).toBe("100.0%");
    expect(textoDeCosto(filas[0].indicadores.costoPorContrato)).toBe("$10,000.00");
    expect(hayGanados(filas)).toBe(true);
    expect(hayGanados(filas.slice(2))).toBe(false);
  });
});
