import { describe, expect, it } from "vitest";

import { semillaCategorias } from "@/modulos/catalogos";
import {
  saldoAlDia,
  saldoDeCuenta,
  semillaCuentasBancarias,
  semillaCuentasPorCobrar,
  semillaCuentasPorPagar,
  semillaMovimientosBancarios,
  semillaPagos,
  type CuentaBase,
  type Pago,
} from "@/modulos/finanzas";
import { sumar } from "@/nucleo/dinero";
import { finDeMes, mesDe, sumarDias, sumarMeses } from "@/nucleo/fechas";
import { IDS_SUCURSALES_DEMO } from "@/nucleo/sesion/semilla";
import type { FechaISO } from "@/nucleo/tipos";

import { polizasPorGenerar } from "../dominio/automaticas";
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
import type { Poliza } from "../dominio/tipos";
import { CODIGOS_SEMILLA, semillaCuentasContables } from "./catalogo-de-cuentas";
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
    expect(cuentas.filter(esCuentaDeSistema)).toHaveLength(10);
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

/** Saldo con signo deudor (cargos − abonos) de una cuenta de sistema al cierre de `fecha`. */
function saldoDeudor(
  polizas: readonly Poliza[],
  codigo: string,
  catalogo: ReturnType<typeof semillaCuentasContables>,
  fecha: FechaISO,
): number {
  const id = catalogo.find((cuenta) => cuenta.codigo === codigo)?.id ?? "";
  const suma = sumasPorCuenta(polizas, null, fecha).get(id);
  return (suma?.cargos ?? 0) - (suma?.abonos ?? 0);
}

/** Cartera en MXN vigente de la sucursal emitida hasta `fecha`, menos sus pagos hasta `fecha`. */
function carteraAl(
  cuentas: readonly CuentaBase[],
  pagos: readonly Pago[],
  sucursalId: string,
  fecha: FechaISO,
): number {
  return sumar(
    cuentas
      .filter(
        (cuenta) =>
          cuenta.sucursalId === sucursalId &&
          cuenta.moneda === "MXN" &&
          !cuenta.cancelada &&
          cuenta.fechaEmision <= fecha,
      )
      .map(
        (cuenta) =>
          cuenta.total -
          sumar(
            pagos
              .filter((pago) => pago.cuentaId === cuenta.id && pago.fecha <= fecha)
              .map((pago) => pago.monto),
          ),
      ),
  );
}

describe("los libros sembrados cuadran con finanzas", () => {
  for (const fecha of ["2026-12-02", "2026-12-17", "2026-12-30", "2027-01-03"]) {
    const catalogo = semillaCuentasContables(fecha);
    const sembradas = semillaPolizas(fecha);
    const meses = mesesSembrados(fecha);
    const cierre = finDeMes(`${meses[meses.length - 1]}-01`);
    const cobrar = semillaCuentasPorCobrar(fecha);
    const pagar = semillaCuentasPorPagar(fecha);
    const pagos = semillaPagos(fecha);
    const bancos = semillaCuentasBancarias(fecha);
    const movimientos = semillaMovimientosBancarios(fecha);

    for (const sucursalId of IDS_SUCURSALES_DEMO) {
      const deSucursal = <T extends { sucursalId: string }>(filas: readonly T[]) =>
        filas.filter((fila) => fila.sucursalId === sucursalId);
      const bancosEnPesos = deSucursal(bancos).filter(
        (banco) => banco.activa && banco.moneda === "MXN",
      );
      const propias = deSucursal(sembradas);
      const generadas = polizasPorGenerar(
        deSucursal(cobrar),
        deSucursal(pagar),
        deSucursal(pagos),
        semillaCategorias(fecha),
        catalogo,
        sembradas,
        mesDe(fecha),
      ).polizas.map((poliza, indice): Poliza => ({
        ...poliza,
        id: `gen-${indice}`,
        folio: `G-${indice}`,
        estado: "APLICADA",
        origen: "AUTOMATICA",
        creadoEn: `${poliza.fecha}T12:00:00`,
        actualizadoEn: `${poliza.fecha}T12:00:00`,
      }));
      const despues = [...propias, ...generadas];
      const saldo = (polizas: readonly Poliza[], codigo: string, al: FechaISO) =>
        saldoDeudor(polizas, codigo, catalogo, al);

      it(`${sucursalId} sembrada el ${fecha}: al cierre del último mes sembrado coincide con finanzas`, () => {
        expect(saldo(propias, CUENTAS_DE_SISTEMA.BANCOS, cierre)).toBeCloseTo(
          sumar(bancosEnPesos.map((banco) => saldoAlDia(banco, movimientos, cierre))),
          2,
        );
        expect(saldo(propias, CUENTAS_DE_SISTEMA.CLIENTES, cierre)).toBeCloseTo(
          carteraAl(cobrar, pagos, sucursalId, cierre),
          2,
        );
        expect(-saldo(propias, CUENTAS_DE_SISTEMA.PROVEEDORES, cierre)).toBeCloseTo(
          carteraAl(pagar, pagos, sucursalId, cierre),
          2,
        );
      });

      it(`${sucursalId} sembrada el ${fecha}: tras generar el mes en curso coincide con finanzas`, () => {
        expect(generadas.every(estaCuadrada)).toBe(true);
        expect(saldo(despues, CUENTAS_DE_SISTEMA.BANCOS, fecha)).toBeCloseTo(
          sumar(bancosEnPesos.map((banco) => saldoDeCuenta(banco, movimientos))),
          2,
        );
        const saldoVigente = (cuentas: readonly CuentaBase[]) =>
          sumar(
            deSucursal(cuentas)
              .filter((cuenta) => cuenta.moneda === "MXN" && !cuenta.cancelada)
              .map((cuenta) => cuenta.saldo),
          );
        expect(saldo(despues, CUENTAS_DE_SISTEMA.CLIENTES, fecha)).toBeCloseTo(
          saldoVigente(cobrar),
          2,
        );
        expect(-saldo(despues, CUENTAS_DE_SISTEMA.PROVEEDORES, fecha)).toBeCloseTo(
          saldoVigente(pagar),
          2,
        );
      });

      it(`${sucursalId} sembrada el ${fecha}: caja, bancos, clientes y proveedores sin saldo contrario`, () => {
        for (const [polizas, al] of [
          [propias, cierre],
          [despues, fecha],
        ] as const) {
          for (const codigo of [
            CUENTAS_DE_SISTEMA.CAJA,
            CUENTAS_DE_SISTEMA.BANCOS,
            CUENTAS_DE_SISTEMA.CLIENTES,
          ]) {
            expect(saldo(polizas, codigo, al)).toBeGreaterThanOrEqual(0);
          }
          expect(
            -saldo(polizas, CUENTAS_DE_SISTEMA.PROVEEDORES, al),
          ).toBeGreaterThanOrEqual(0);
        }
      });
    }

    it(`sembrada el ${fecha}: la conciliación cierra el último mes de cada sucursal, cuadrada y aplicada`, () => {
      const conciliaciones = sembradas.filter(
        (poliza) => poliza.concepto === "Conciliación con finanzas",
      );
      expect(conciliaciones.map((poliza) => poliza.sucursalId).sort()).toEqual(
        [...IDS_SUCURSALES_DEMO].sort(),
      );
      const retenidas = catalogo.find(
        (cuenta) => cuenta.codigo === CODIGOS_SEMILLA.UTILIDADES_RETENIDAS,
      )?.id;
      for (const poliza of conciliaciones) {
        expect(poliza.fecha).toBe(cierre);
        expect(poliza.estado).toBe("APLICADA");
        expect(estaCuadrada(poliza)).toBe(true);
        expect(poliza.movimientos.some((m) => m.cuentaId === retenidas)).toBe(true);
      }
    });
  }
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
