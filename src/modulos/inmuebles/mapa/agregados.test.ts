import { describe, expect, it } from "vitest";

import { semillaInmuebles } from "../datos/semillas";
import { TODAS, ciudadesDe } from "../dominio/ocupacion";
import {
  filtrarPorCiudad,
  kpisMapa,
  ordenarPlazasMapa,
  pinesDePlazas,
  resumirPlazasMapa,
} from "./agregados";

const HOY = "2026-12-13";

describe("mapa de plazas", () => {
  const { plazas, locales } = semillaInmuebles(HOY);
  const resumen = resumirPlazasMapa(plazas, locales);

  it("sin filtro hay un pin por plaza y la ocupación es la de las plazas en operación", () => {
    const kpis = kpisMapa(filtrarPorCiudad(resumen, TODAS));
    expect(pinesDePlazas(resumen)).toHaveLength(plazas.length);
    const operativas = new Set(
      plazas.filter((p) => p.estatus === "EN_OPERACION").map((p) => p.id),
    );
    const suyos = locales.filter((l) => operativas.has(l.plazaId));
    expect(kpis).toMatchObject({
      plazas: 12,
      ciudades: 6,
      enPreventa: 2,
      ocupacion: suyos.filter((l) => l.estatus === "OCUPADO").length / suyos.length,
    });
  });

  it("al filtrar por ciudad los indicadores y los pines se reducen a esa ciudad", () => {
    const ciudad = "Aguascalientes";
    expect(ciudadesDe(plazas)).toContain(ciudad);
    const filtradas = filtrarPorCiudad(resumen, ciudad);
    const deLaCiudad = plazas.filter((p) => p.ciudad === ciudad);
    expect(pinesDePlazas(filtradas).map((p) => p.id)).toEqual(
      deLaCiudad.map((p) => p.id),
    );
    const ids = new Set(deLaCiudad.map((p) => p.id));
    const suyos = locales.filter((l) => ids.has(l.plazaId));
    expect(kpisMapa(filtradas)).toEqual({
      plazas: deLaCiudad.length,
      ciudades: 1,
      ocupacion:
        suyos.filter((l) => l.estatus === "OCUPADO").length /
        suyos.filter((l) => l.estatus !== "PREVENTA").length,
      enPreventa: 1,
      porColocar: suyos.filter(
        (l) => l.estatus === "DISPONIBLE" || l.estatus === "PREVENTA",
      ).length,
    });
  });

  it("el pin de una plaza en preventa es neutro y sin porcentaje", () => {
    const preventa = resumen.find((p) => p.plaza.estatus === "PREVENTA");
    const [pin] = pinesDePlazas(preventa ? [preventa] : []);
    expect(pin).toMatchObject({ tono: "neutro", forma: "rombo" });
    expect(pin.valor).toBeUndefined();
  });

  it("ordena por ocupación, por colocar o nombre", () => {
    const porOcupacion = ordenarPlazasMapa(resumen, "OCUPACION");
    expect(porOcupacion[0].ocupacion).toBeGreaterThanOrEqual(porOcupacion[1].ocupacion);
    const porColocar = ordenarPlazasMapa(resumen, "DISPONIBLES");
    expect(porColocar[0].porColocar).toBeGreaterThanOrEqual(porColocar[1].porColocar);
    const porNombre = ordenarPlazasMapa(resumen, "NOMBRE").map((p) => p.plaza.nombre);
    expect(porNombre).toEqual(porNombre.toSorted((a, b) => a.localeCompare(b, "es")));
  });
});
