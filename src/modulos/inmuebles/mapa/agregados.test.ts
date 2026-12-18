import { describe, expect, it } from "vitest";

import { semillaInmuebles } from "../datos/semillas";
import { TODAS, ciudadesDe, proximosVencimientos } from "../dominio/ocupacion";
import { primeraCorrida } from "../operacion/dominio/rentas";
import {
  PLAZAS_CON_MAS_DISPONIBILIDAD,
  filtrarPorCiudad,
  kpisMapa,
  kpisPanorama,
  masDisponibilidad,
  ocupacionPorCiudad,
  ordenarPlazasMapa,
  pinesDePlazas,
  resumirPlazasMapa,
  soloConDisponibilidad,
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

describe("panorama de plazas", () => {
  const { plazas, locales, contratos } = semillaInmuebles(HOY);
  const resumen = resumirPlazasMapa(plazas, locales);

  it("«Solo con disponibilidad» deja las plazas con algún local por colocar", () => {
    const conDisponibilidad = soloConDisponibilidad(resumen);
    expect(conDisponibilidad.length).toBeGreaterThan(0);
    expect(conDisponibilidad.every((p) => p.porColocar > 0)).toBe(true);
    expect(resumen.filter((p) => p.porColocar > 0)).toHaveLength(
      conDisponibilidad.length,
    );
  });

  it("«Ocupación por ciudad» cubre las 6 ciudades con plazas en operación", () => {
    const porCiudad = ocupacionPorCiudad(resumen);
    expect(porCiudad).toHaveLength(6);
    const operativas = plazas.filter((p) => p.estatus === "EN_OPERACION");
    expect(porCiudad.reduce((s, c) => s + c.plazas, 0)).toBe(operativas.length);
    const [primera] = porCiudad;
    const suyos = locales.filter((l) =>
      operativas.some((p) => p.id === l.plazaId && p.ciudad === primera.ciudad),
    );
    expect(primera.ocupacion).toBe(
      suyos.filter((l) => l.estatus === "OCUPADO").length / suyos.length,
    );
  });

  it("«Más disponibilidad» ordena por locales por colocar y marca la preventa", () => {
    const lista = masDisponibilidad(resumen);
    expect(lista.length).toBeLessThanOrEqual(PLAZAS_CON_MAS_DISPONIBILIDAD);
    const porColocar = lista.map((p) => p.plaza.porColocar);
    expect(porColocar).toEqual(porColocar.toSorted((a, b) => b - a));
    const preventa = lista.filter((p) => p.preventa);
    expect(preventa.length).toBeGreaterThan(0);
    expect(preventa.every((p) => p.etiqueta === "Nueva · preventa")).toBe(true);
    const enOperacion = lista.find((p) => !p.preventa);
    expect(enOperacion?.etiqueta).toMatch(/disponibles?$/);
  });

  it("los seis KPIs: plazas, locales, ocupación, por colocar, cobranza y por vencer", () => {
    const vigentes = contratos.filter((c) => c.estado === "VIGENTE");
    // Las rentas no se siembran: las emite la tarea diaria. Se emiten aquí y
    // las ya vencidas quedan pagadas a la mitad.
    const rentas = primeraCorrida(vigentes, [], HOY).map((cuenta) =>
      cuenta.fechaVencimiento !== undefined && cuenta.fechaVencimiento <= HOY
        ? { ...cuenta, pagado: cuenta.total / 2, saldo: cuenta.total / 2 }
        : cuenta,
    );
    const delMes = rentas.filter((c) => c.fechaEmision.slice(0, 7) === HOY.slice(0, 7));
    expect(delMes.length).toBeGreaterThan(0);
    const kpis = kpisPanorama(resumen, contratos, rentas, HOY);
    expect(kpis).toMatchObject({
      ...kpisMapa(resumen),
      locales: locales.length,
      contratosPorVencer: proximosVencimientos(locales, contratos, HOY).length,
    });
    expect(kpis.facturadoDelMes).toBeCloseTo(delMes.reduce((s, c) => s + c.total, 0));
    expect(kpis.cobradoAlDia).toBeCloseTo(0.5);
    expect(kpis.contratosPorVencer).toBeGreaterThan(0);
    expect(kpisPanorama(resumen, contratos, [], HOY).cobradoAlDia).toBeNull();
  });
});
