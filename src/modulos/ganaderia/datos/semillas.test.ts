import { describe, expect, it } from "vitest";

import { sumarDias, sumarMeses } from "@/nucleo/fechas";

import {
  consumosContraNormal,
  cumplimientoDeFases,
  diasSinConsumo,
  maizDelCierre,
} from "../dominio/alimentacion";
import {
  alcanzaObjetivo,
  CLASE_POR_ZONA,
  consumoNormalPonderado,
  costoDeRacion,
  DIAS_DEL_CICLO_ESTANDAR,
  PARAMETROS_POR_CLASE,
  VENTANA_DE_CONSUMO,
} from "../dominio/parametros";
import {
  entradaDeMargen,
  gdpReal,
  margenProyectado,
  pesoFinalProyectado,
} from "../dominio/proyeccion";
import type { CicloDeEngorda } from "../dominio/tipos";
import {
  semillaCiclos,
  semillaConsumos,
  semillaCorrales,
  semillaListasDePrecio,
  semillaPesajes,
  semillaProveedoresDeGanado,
} from "./semillas";

const FECHAS = ["2026-12-07", "2026-12-01", "2027-01-05"];

/** Fin de un ciclo: su cierre o, si sigue abierto, el último día planeado. */
function finDe(ciclo: CicloDeEngorda): string {
  return ciclo.cierre?.fecha ?? sumarDias(ciclo.inicio, ciclo.diasDelCiclo);
}

describe.each(FECHAS)("semillas de ganadería sembradas el %s", (hoy) => {
  const proveedores = semillaProveedoresDeGanado(hoy);
  const corrales = semillaCorrales(hoy);
  const ciclos = semillaCiclos(hoy);
  const pesajes = semillaPesajes(hoy);
  const consumos = semillaConsumos(hoy);
  const listas = semillaListasDePrecio(hoy);
  const abiertos = ciclos.filter((c) => c.estado === "ABIERTO");
  const cerrados = ciclos.filter((c) => c.estado === "CERRADO");
  const ayer = sumarDias(hoy, -1);

  function margenDe(ciclo: CicloDeEngorda): number {
    const entrada = entradaDeMargen(ciclo, pesajes, consumos, listas, hoy);
    if (!entrada) throw new Error(`El ciclo ${ciclo.folio} no tiene precio vigente.`);
    return margenProyectado(entrada).margen;
  }

  function responsableDe(ciclo: CicloDeEngorda): string {
    return corrales.find((c) => c.id === ciclo.corralId)?.responsableDeTurno ?? "";
  }

  it("caben en el presupuesto y no repiten ids", () => {
    for (const filas of [proveedores, corrales, ciclos, pesajes, consumos, listas]) {
      expect(filas.length).toBeLessThanOrEqual(300);
      expect(new Set(filas.map((f) => f.id)).size).toBe(filas.length);
    }
    expect(proveedores).toHaveLength(6);
    expect(listas).toHaveLength(117);
    expect(new Set(ciclos.map((c) => c.folio)).size).toBe(ciclos.length);
    expect(ciclos.every((c) => /^C-\d{4}-\d{4}$/.test(c.folio))).toBe(true);
  });

  it("trae dos proveedores por zona y 24 corrales, 15 y 9, con claves sin repetir", () => {
    for (const zona of ["NORTE", "CENTRO", "BAJIO"]) {
      expect(proveedores.filter((p) => p.zona === zona)).toHaveLength(2);
    }
    expect(corrales).toHaveLength(24);
    expect(corrales.filter((c) => c.sucursalId === "suc-001")).toHaveLength(15);
    expect(corrales.filter((c) => c.sucursalId === "suc-002")).toHaveLength(9);
    expect(new Set(corrales.map((c) => c.clave)).size).toBe(24);
  });

  it("todo ciclo apunta a su corral y su proveedor, en su sucursal y con la clase de su zona", () => {
    for (const ciclo of ciclos) {
      const corral = corrales.find((c) => c.id === ciclo.corralId);
      const proveedor = proveedores.find((p) => p.id === ciclo.proveedorId);
      expect(corral).toBeDefined();
      expect(proveedor).toBeDefined();
      expect(ciclo.sucursalId).toBe(corral?.sucursalId);
      expect(ciclo.zona).toBe(proveedor?.zona);
      expect(ciclo.clase).toBe(proveedor && CLASE_POR_ZONA[proveedor.zona]);
      expect(ciclo.cabezas).toBeLessThanOrEqual(corral?.capacidad ?? 0);
      expect(ciclo.diasDelCiclo).toBe(DIAS_DEL_CICLO_ESTANDAR);
    }
  });

  it("hay 12 abiertos y 30 cerrados en los últimos 8 meses, con cierre y reimplante", () => {
    expect(abiertos).toHaveLength(12);
    expect(cerrados).toHaveLength(30);
    const hace8Meses = sumarMeses(hoy, -8);
    for (const ciclo of cerrados) {
      const cierre = ciclo.cierre;
      if (!cierre) throw new Error(`El ciclo ${ciclo.folio} no tiene cierre.`);
      expect(cierre.fecha >= hace8Meses && cierre.fecha < hoy).toBe(true);
      expect(gdpReal(ciclo, pesajes)).toBeDefined();
      const original = pesoFinalProyectado(ciclo, []).antes;
      expect(Math.abs(cierre.pesoFinal - original) / original).toBeLessThanOrEqual(0.03);
      expect(cierre.cabezasEnRastro).toBeLessThanOrEqual(ciclo.cabezas);
      expect(cierre.cabezasEnRastro).toBeGreaterThanOrEqual(ciclo.cabezas * 0.98);
      const { margen } = margenProyectado({
        cabezas: ciclo.cabezas,
        cabezasVendidas: cierre.cabezasEnRastro,
        pesoFinal: cierre.pesoFinal,
        precioVenta: cierre.precioVentaPorKilo,
        pesoOrigen: ciclo.pesoOrigen,
        precioCompra: ciclo.precioCompraPorKilo,
        consumoPorCabezaDia: consumoNormalPonderado(ciclo.diasDelCiclo),
        dias: ciclo.diasDelCiclo,
        costoRacion: costoDeRacion(maizDelCierre(listas, cierre.fecha)),
      });
      expect(cierre.margenReal).toBe(margen);
      expect(margen).toBeGreaterThanOrEqual(-0.05);
      expect(margen).toBeLessThanOrEqual(0.15);
    }
  });

  it("los abiertos enseñan un margen bajo con GDP baja, uno que alcanza y todos en rango", () => {
    const margenes = abiertos.map(margenDe);
    expect(margenes.every((m) => m >= -0.05 && m <= 0.15)).toBe(true);
    expect(abiertos.some((c, i) => alcanzaObjetivo(margenes[i], c.clase))).toBe(true);
    expect(
      abiertos.some((c, i) => {
        const gdp = gdpReal(c, pesajes);
        return (
          gdp !== undefined &&
          gdp < PARAMETROS_POR_CLASE[c.clase].gdpEsperada &&
          !alcanzaObjetivo(margenes[i], c.clase)
        );
      }),
    ).toBe(true);
  });

  it("por clave de corral, el primer abierto bajo el objetivo ya pasó el reimplante con GDP baja", () => {
    const claveDe = (c: CicloDeEngorda) =>
      corrales.find((x) => x.id === c.corralId)?.clave ?? "";
    const primero = [...abiertos]
      .sort((a, b) => (claveDe(a) < claveDe(b) ? -1 : 1))
      .find((c) => !alcanzaObjetivo(margenDe(c), c.clase));
    if (!primero) throw new Error("La semilla trae un abierto bajo el objetivo.");
    const gdp = gdpReal(primero, pesajes);
    expect(gdp).toBeDefined();
    expect(gdp ?? 0).toBeLessThan(PARAMETROS_POR_CLASE[primero.clase].gdpEsperada);
  });

  it("un ciclo en adaptación trae dos días atípicos seguidos entre hoy − 6 y ayer", () => {
    const conAtipicos = abiertos.filter((c) => {
      const dias = consumosContraNormal(c, consumos, ayer, 6);
      return dias.some((d, i) => d.atipico && dias[i + 1]?.atipico && d.normal === 10);
    });
    expect(conAtipicos.length).toBeGreaterThanOrEqual(1);
    const ciclo = conAtipicos[0];
    const dia = consumosContraNormal(ciclo, consumos, hoy, 1)[0].dia;
    expect(dia).toBeGreaterThanOrEqual(7);
    expect(dia).toBeLessThanOrEqual(13);
  });

  it("hay un cambio de fase pendiente de 1 a 3 días y otro de más de 3", () => {
    const pendientes = abiertos.flatMap((c) =>
      cumplimientoDeFases(c, responsableDe(c), hoy).filter((x) => !x.hecho),
    );
    expect(pendientes.some((p) => p.retraso >= 1 && p.retraso <= 3)).toBe(true);
    expect(pendientes.some((p) => p.retraso > 3)).toBe(true);
  });

  it("hay dos ciclos por cerrar sin salida, uno con ID duplicado, sin remisión y dos días sin consumo", () => {
    const porCerrar = abiertos.filter(
      (c) => sumarDias(c.inicio, c.diasDelCiclo) <= sumarDias(hoy, 7),
    );
    expect(porCerrar.length).toBeGreaterThanOrEqual(2);
    for (const ciclo of porCerrar) {
      expect(pesajes.some((p) => p.cicloId === ciclo.id && p.tipo === "SALIDA")).toBe(
        false,
      );
    }
    const desde = sumarDias(hoy, -(VENTANA_DE_CONSUMO - 1));
    expect(
      porCerrar.some(
        (c) =>
          c.idsDuplicados > 0 &&
          !c.remisionRecibida &&
          diasSinConsumo(c, consumos, desde < c.inicio ? c.inicio : desde, ayer) === 2,
      ),
    ).toBe(true);
  });

  it("cada proveedor inició un ciclo en los últimos 6 meses y uno del Norte con dos precios", () => {
    const hace6Meses = sumarMeses(hoy, -6);
    for (const proveedor of proveedores) {
      expect(
        ciclos.some((c) => c.proveedorId === proveedor.id && c.inicio >= hace6Meses),
      ).toBe(true);
    }
    expect(
      proveedores.some(
        (p) =>
          p.zona === "NORTE" &&
          new Set(
            ciclos
              .filter((c) => c.proveedorId === p.id && c.inicio >= hace6Meses)
              .map((c) => c.precioCompraPorKilo),
          ).size >= 2,
      ),
    ).toBe(true);
  });

  it("un corral no tiene ciclos traslapados y a lo más uno abierto", () => {
    for (const corral of corrales) {
      const suyos = ciclos
        .filter((c) => c.corralId === corral.id)
        .sort((a, b) => (a.inicio < b.inicio ? -1 : 1));
      expect(suyos.filter((c) => c.estado === "ABIERTO").length).toBeLessThanOrEqual(1);
      for (let i = 1; i < suyos.length; i += 1) {
        expect(finDe(suyos[i - 1]) < suyos[i].inicio).toBe(true);
      }
    }
  });

  it("ningún consumo es de hoy ni cae fuera de la ventana, y solo los abiertos los traen", () => {
    const desde = sumarDias(hoy, -(VENTANA_DE_CONSUMO - 1));
    for (const consumo of consumos) {
      expect(consumo.fecha >= desde && consumo.fecha <= ayer).toBe(true);
      expect(abiertos.some((c) => c.id === consumo.cicloId)).toBe(true);
    }
  });

  it("ninguna fecha es futura salvo el fin planeado de los abiertos", () => {
    const fechas = [
      ...ciclos.flatMap((c) => [c.inicio, ...c.cambiosDeFase.map((x) => x.fecha)]),
      ...cerrados.map(finDe),
      ...pesajes.map((p) => p.fecha),
      ...consumos.map((c) => c.fecha),
      ...listas.map((l) => l.semana),
    ];
    expect(fechas.every((f) => f <= hoy)).toBe(true);
  });
});
