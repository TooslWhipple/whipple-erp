import { describe, expect, it } from "vitest";

import type { InmuebleDelCliente } from "../dominio/tipos";
import {
  entradaDeReporte,
  esquemaReporte,
  localesReportables,
  reporteVacio,
} from "./esquemas";

const INMUEBLES: InmuebleDelCliente[] = [
  {
    clave: "local:loc-1",
    tipo: "LOCAL",
    nombre: "Farmacia",
    lugar: "Plaza Norte · Local A-01",
    rentaMensual: 10_000,
    desde: "2026-01-01",
    hasta: "2027-01-01",
    plazaId: "plz-1",
    localId: "loc-1",
  },
  {
    clave: "oficina:esp-1",
    tipo: "OFICINA",
    nombre: "Oficina 102",
    lugar: "Corporativo · Oficina 102",
    rentaMensual: 14_500,
    desde: "2026-01-01",
    hasta: "2027-01-01",
    espacioId: "esp-1",
  },
];

function mensajes(resultado: {
  success: boolean;
  error?: { issues: { message: string }[] };
}) {
  return resultado.success ? [] : (resultado.error?.issues.map((i) => i.message) ?? []);
}

describe("reportar un caso", () => {
  const locales = localesReportables(INMUEBLES);
  const esquema = esquemaReporte(locales);

  it("solo ofrece los locales, nunca las oficinas", () => {
    expect(locales.map((l) => l.localId)).toEqual(["loc-1"]);
    expect(reporteVacio(locales).localId).toBe("loc-1");
  });

  it("exige un local propio, tipo y una descripción de al menos 10 caracteres", () => {
    const valido = {
      localId: "loc-1",
      tipo: "FUGA",
      descripcion: "Gotea el baño del local",
    };
    expect(esquema.safeParse(valido).success).toBe(true);
    expect(mensajes(esquema.safeParse({ ...valido, localId: "loc-ajeno" }))).toEqual([
      "Elige uno de tus locales.",
    ]);
    expect(mensajes(esquema.safeParse({ ...valido, localId: "" }))).toContain(
      "Elige tu local.",
    );
    expect(mensajes(esquema.safeParse({ ...valido, descripcion: "  corta  " }))).toEqual([
      "Describe el caso con al menos 10 caracteres.",
    ]);
    expect(esquema.safeParse({ ...valido, tipo: "INVENTADO" }).success).toBe(false);
  });

  it("arma la entrada con la plaza del local elegido", () => {
    expect(
      entradaDeReporte(
        { localId: "loc-1", tipo: "FALLA", descripcion: "No hay luz" },
        locales,
      ),
    ).toEqual({
      plazaId: "plz-1",
      localId: "loc-1",
      tipo: "FALLA",
      descripcion: "No hay luz",
    });
    expect(() =>
      entradaDeReporte(
        { localId: "loc-x", tipo: "FALLA", descripcion: "No hay luz" },
        locales,
      ),
    ).toThrow("Elige uno de tus locales.");
  });
});
