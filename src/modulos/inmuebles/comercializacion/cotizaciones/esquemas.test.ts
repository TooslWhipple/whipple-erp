import { describe, expect, it } from "vitest";

import { crearLocal } from "../../dominio/fixtures";
import type { Campana } from "../../operacion/dominio/tipos";
import { crearCotizacion } from "../dominio/fixtures";
import {
  cotizacionVacia,
  entradaDeFormulario,
  esquemaCotizacion,
  esquemaOferta,
  formularioDeCotizacion,
  opcionesDeCampana,
  type CotizacionFormulario,
} from "./esquemas";

const LOCAL = crearLocal(); // lista $10,000 y mínimo $9,000

function formulario(parcial: Partial<CotizacionFormulario> = {}): CotizacionFormulario {
  return {
    ...cotizacionVacia(LOCAL, "usr-010", "2026-12-13", "alimentos"),
    clienteId: "cli-0001",
    nombreComercial: "Café",
    ...parcial,
  };
}

function errores(valores: CotizacionFormulario): string[] {
  const resultado = esquemaCotizacion.safeParse(valores);
  return resultado.success ? [] : resultado.error.issues.map((i) => i.path.join("."));
}

describe("esquema de la cotización", () => {
  it("la renta nace en el precio de lista y se puede guardar bajo el mínimo", () => {
    expect(cotizacionVacia(LOCAL, "usr-010", "2026-12-13", "moda").rentaMensual).toBe(
      10_000,
    );
    expect(errores(formulario({ rentaMensual: 8_000 }))).toEqual([]);
  });

  it("el plazo va de 1 a 60 meses", () => {
    expect(errores(formulario({ plazoMeses: 0 }))).toContain("plazoMeses");
    expect(errores(formulario({ plazoMeses: 61 }))).toContain("plazoMeses");
    expect(errores(formulario({ plazoMeses: 1 }))).toEqual([]);
    expect(errores(formulario({ plazoMeses: 60 }))).toEqual([]);
    expect(
      esquemaOferta.safeParse({ rentaMensual: 1, plazoMeses: 61, mesesGracia: 0 })
        .success,
    ).toBe(false);
  });

  it("la gracia debe ser menor que el plazo", () => {
    expect(errores(formulario({ plazoMeses: 2, mesesGracia: 2 }))).toContain(
      "mesesGracia",
    );
  });

  it("pide el cliente o el nombre del prospecto, y un RFC de prospecto debe ser válido y de su tipo", () => {
    expect(errores(formulario({ clienteId: "" }))).toContain("clienteId");
    const prospecto = formulario({ tipoDestinatario: "PROSPECTO", prospectoNombre: "" });
    expect(errores(prospecto)).toContain("prospectoNombre");
    expect(
      errores({ ...prospecto, prospectoNombre: "Uno", prospectoRfc: "XYZ" }),
    ).toContain("prospectoRfc");
    expect(
      errores({
        ...prospecto,
        prospectoNombre: "Uno",
        prospectoRfc: "TELM900312QW5",
        prospectoTipoPersona: "MORAL",
      }),
    ).toContain("prospectoRfc");
    expect(errores({ ...prospecto, prospectoNombre: "Uno", prospectoRfc: "" })).toEqual(
      [],
    );
  });

  it("sin regla propia pacta la del local", () => {
    expect(entradaDeFormulario(formulario(), LOCAL).reglaPactada).toEqual(LOCAL.regla);
  });
});

describe("origen y campaña del prospecto", () => {
  const PROSPECTO: Partial<CotizacionFormulario> = {
    tipoDestinatario: "PROSPECTO",
    prospectoNombre: "Heladería del Parque",
  };
  const campana = (cambios: Partial<Campana>): Campana => ({
    id: "cmp-0001",
    sucursalId: "suc-001",
    creadoEn: "2026-10-01T09:00:00-06:00",
    actualizadoEn: "2026-10-01T09:00:00-06:00",
    nombre: "Expo",
    canal: "EVENTO",
    inicio: "2026-10-01",
    inversion: 10_000,
    ...cambios,
  });

  it("el formulario de un prospecto conserva origen y campaña al armar la entrada", () => {
    const entrada = entradaDeFormulario(
      formulario({
        ...PROSPECTO,
        prospectoOrigen: "BROKER",
        prospectoCampanaId: "cmp-0002",
      }),
      LOCAL,
    );
    expect(entrada.destinatario).toEqual({
      tipo: "PROSPECTO",
      prospecto: {
        nombre: "Heladería del Parque",
        tipoPersona: "MORAL",
        origen: "BROKER",
        campanaId: "cmp-0002",
      },
    });
  });

  it("sin origen ni campaña es válido y no los trae", () => {
    const valores = formulario(PROSPECTO);
    expect(errores(valores)).toEqual([]);
    const entrada = entradaDeFormulario(valores, LOCAL);
    expect(entrada.destinatario).toEqual({
      tipo: "PROSPECTO",
      prospecto: { nombre: "Heladería del Parque", tipoPersona: "MORAL" },
    });
  });

  it("una campaña ya no vigente se conserva al editar", () => {
    const terminada = campana({ id: "cmp-0003", fin: "2026-11-01" });
    const vigente = campana({ id: "cmp-0001" });
    const ajena = campana({ id: "cmp-0004", sucursalId: "suc-002" });
    const cotizacion = crearCotizacion({
      destinatario: {
        tipo: "PROSPECTO",
        prospecto: { nombre: "Heladería", tipoPersona: "MORAL", campanaId: "cmp-0003" },
      },
    });
    const valores = formularioDeCotizacion(cotizacion);
    expect(valores.prospectoCampanaId).toBe("cmp-0003");
    expect(
      opcionesDeCampana(
        [terminada, vigente, ajena],
        "suc-001",
        "2026-12-13",
        valores.prospectoCampanaId,
      ).map((c) => c.id),
    ).toEqual(["cmp-0003", "cmp-0001"]);
    expect(
      opcionesDeCampana([terminada, vigente, ajena], "suc-001", "2026-12-13", "").map(
        (c) => c.id,
      ),
    ).toEqual(["cmp-0001"]);
  });

  it("el formulario de un cliente no trae origen ni campaña", () => {
    const entrada = entradaDeFormulario(
      formulario({ prospectoOrigen: "REDES", prospectoCampanaId: "cmp-0001" }),
      LOCAL,
    );
    expect(entrada.destinatario).toEqual({ tipo: "CLIENTE", clienteId: "cli-0001" });
  });
});
