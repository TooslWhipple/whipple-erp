import { describe, expect, it } from "vitest";

import { finDeMes, mesDe, sumarDias, sumarMeses } from "@/nucleo/fechas";
import { IDS_SUCURSALES_DEMO } from "@/nucleo/sesion/semilla";

import { sumasPorCuenta } from "../dominio/balanza";
import {
  estadoDeCumplimiento,
  inicioDeObligacion,
  periodosConVencimientoEntre,
  type EstadoCumplimiento,
} from "../dominio/cumplimiento";
import { CUENTAS_DE_SISTEMA, esAfectable, esCuentaDeSistema } from "../dominio/cuentas";
import { balanceGeneral, estadoDeResultados } from "../dominio/estados";
import { estaCuadrada } from "../dominio/polizas";
import { semillaCuentasContables } from "./catalogo-de-cuentas";
import {
  mesesSembrados,
  semillaCumplimientos,
  semillaObligaciones,
  semillaPolizas,
} from "./semillas";

const HOY = "2026-12-07";
const cuentas = semillaCuentasContables(HOY);
const polizas = semillaPolizas(HOY);
const porId = new Map(cuentas.map((cuenta) => [cuenta.id, cuenta]));

describe("catálogo de cuentas", () => {
  it("tiene dos niveles, códigos únicos y todas las cuentas de sistema afectables", () => {
    expect(new Set(cuentas.map((cuenta) => cuenta.codigo)).size).toBe(cuentas.length);
    for (const cuenta of cuentas) {
      if (cuenta.padreId) {
        expect(porId.get(cuenta.padreId)?.padreId).toBeUndefined();
        expect(porId.get(cuenta.padreId)?.tipo).toBe(cuenta.tipo);
      }
    }
    for (const codigo of Object.values(CUENTAS_DE_SISTEMA)) {
      const cuenta = cuentas.find((candidata) => candidata.codigo === codigo);
      expect(cuenta && esAfectable(cuenta, cuentas)).toBe(true);
    }
    expect(cuentas.filter(esCuentaDeSistema)).toHaveLength(9);
  });
});

describe("semilla de pólizas", () => {
  it("todas están cuadradas, aplicadas y solo afectan cuentas de último nivel", () => {
    expect(polizas.length).toBeLessThanOrEqual(300);
    for (const poliza of polizas) {
      expect(estaCuadrada(poliza)).toBe(true);
      expect(poliza.estado).toBe("APLICADA");
      expect(poliza.origen).toBe("SEMILLA");
      expect(poliza.movimientos.length).toBeGreaterThanOrEqual(2);
      for (const movimiento of poliza.movimientos) {
        const cuenta = porId.get(movimiento.cuentaId);
        expect(cuenta && esAfectable(cuenta, cuentas)).toBe(true);
      }
    }
  });

  it("no siembra el mes en curso y cubre los 14 meses anteriores", () => {
    expect(polizas.some((poliza) => mesDe(poliza.fecha) >= mesDe(HOY))).toBe(false);
    const meses = new Set(polizas.map((poliza) => mesDe(poliza.fecha)));
    expect([...meses].sort()).toEqual(mesesSembrados(HOY));
  });

  it("cada sucursal tiene sus pólizas, con folios únicos y bancos y clientes sin saldo negativo", () => {
    const bancos = cuentas.find((cuenta) => cuenta.codigo === CUENTAS_DE_SISTEMA.BANCOS);
    const clientes = cuentas.find(
      (cuenta) => cuenta.codigo === CUENTAS_DE_SISTEMA.CLIENTES,
    );
    for (const sucursalId of IDS_SUCURSALES_DEMO) {
      const propias = polizas.filter((poliza) => poliza.sucursalId === sucursalId);
      expect(propias.length).toBeGreaterThan(14 * 6);
      expect(new Set(propias.map((poliza) => poliza.folio)).size).toBe(propias.length);
      for (const mes of mesesSembrados(HOY)) {
        const sumas = sumasPorCuenta(propias, null, finDeMes(`${mes}-01`));
        for (const cuenta of [bancos, clientes]) {
          const saldo = sumas.get(cuenta?.id ?? "");
          expect((saldo?.cargos ?? 0) - (saldo?.abonos ?? 0)).toBeGreaterThanOrEqual(0);
        }
      }
    }
    const matriz = polizas.filter(
      (poliza) => poliza.sucursalId === IDS_SUCURSALES_DEMO[0],
    );
    const guadalajara = polizas.filter(
      (poliza) => poliza.sucursalId === IDS_SUCURSALES_DEMO[1],
    );
    expect(
      estadoDeResultados(matriz, cuentas, "2000-01-01", HOY).ingresos,
    ).toBeGreaterThan(
      estadoDeResultados(guadalajara, cuentas, "2000-01-01", HOY).ingresos,
    );
  });

  it("el balance general a hoy cumple activo = pasivo + capital + resultados", () => {
    const balance = balanceGeneral(polizas, cuentas, HOY);
    expect(balance.cuadra).toBe(true);
    expect(balance.activo.total).toBeGreaterThan(0);
    for (const sucursalId of IDS_SUCURSALES_DEMO) {
      const propias = polizas.filter((poliza) => poliza.sucursalId === sucursalId);
      expect(balanceGeneral(propias, cuentas, HOY).cuadra).toBe(true);
    }
  });

  it("los últimos 12 meses tienen utilidad positiva y hay meses flojos", () => {
    const desde = `${mesDe(sumarMeses(HOY, -12))}-01`;
    const hasta = sumarDias(`${mesDe(HOY)}-01`, -1);
    expect(estadoDeResultados(polizas, cuentas, desde, hasta).utilidad).toBeGreaterThan(
      0,
    );
    const margenes = mesesSembrados(HOY).map((mes) => {
      const resultado = estadoDeResultados(
        polizas,
        cuentas,
        `${mes}-01`,
        finDeMes(`${mes}-01`),
      );
      return resultado.utilidad / resultado.ingresos;
    });
    expect(Math.min(...margenes)).toBeLessThan(0.05);
    expect(Math.max(...margenes)).toBeGreaterThan(0.1);
  });
});

describe("semilla de cumplimiento", () => {
  const obligaciones = semillaObligaciones(HOY);
  const cumplimientos = semillaCumplimientos(HOY);

  it("siembra las obligaciones con responsable y las anuales con mes límite", () => {
    expect(obligaciones.length).toBe(10);
    for (const obligacion of obligaciones) {
      expect(obligacion.responsableId).toMatch(/^usr-/);
      if (obligacion.periodicidad === "ANUAL") {
        expect(obligacion.mesLimite).toBeGreaterThanOrEqual(1);
      }
    }
  });

  it("hay al menos un cumplimiento en cada estado, con la mayoría cumplidos", () => {
    const estados: EstadoCumplimiento[] = [];
    for (const obligacion of obligaciones) {
      const periodos = periodosConVencimientoEntre(
        obligacion,
        inicioDeObligacion(obligacion),
        sumarDias(HOY, 30),
      );
      for (const periodo of periodos) {
        const registro = cumplimientos.find(
          (c) => c.obligacionId === obligacion.id && c.periodo === periodo,
        );
        estados.push(estadoDeCumplimiento(registro, obligacion, periodo, HOY));
      }
    }
    for (const estado of ["CUMPLIDA", "A_TIEMPO", "EN_RIESGO", "ATRASADA"] as const) {
      expect(estados).toContain(estado);
    }
    const cumplidas = estados.filter((estado) => estado === "CUMPLIDA").length;
    expect(cumplidas / estados.length).toBeGreaterThan(0.5);
  });

  it("cada cumplimiento apunta a una obligación sembrada", () => {
    const ids = new Set(obligaciones.map((obligacion) => obligacion.id));
    expect(cumplimientos.every((c) => ids.has(c.obligacionId))).toBe(true);
    expect(cumplimientos.length).toBeLessThanOrEqual(300);
  });
});
