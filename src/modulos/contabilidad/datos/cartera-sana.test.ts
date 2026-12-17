import { describe, expect, it } from "vitest";

import { semillaCategorias } from "@/modulos/catalogos";
import {
  comoFacturable,
  contratosVigentesDeOficina,
  semillaContratosDeOficina,
} from "@/modulos/espacios";
import {
  kpisCartera,
  semillaCuentasPorCobrar,
  semillaCuentasPorPagar,
  semillaMovimientosBancarios,
  semillaPagos,
} from "@/modulos/finanzas";
import {
  contratosQueEmiten,
  primeraCorrida,
  semillaContratos,
} from "@/modulos/inmuebles";
import { mesDe } from "@/nucleo/fechas";
import { semillaDeTexto } from "@/nucleo/prng";
import { IDS_SUCURSALES_DEMO } from "@/nucleo/sesion/semilla";
import type { FechaISO } from "@/nucleo/tipos";

import { polizasPorGenerar } from "../dominio/automaticas";
import type { Poliza } from "../dominio/tipos";
import { reporteEjecutivo } from "../indicadores/agregados";
import { semillaCuentasContables } from "./catalogo-de-cuentas";
import { semillaPolizas } from "./semillas";

/*
 * Cartera sana (sub-plan 07 del catálogo 88, decisión 20; invariante de la
 * oleada 2): con las semillas, los días de cobro del reporte ejecutivo quedan
 * entre 40 y 65 y el saldo vencido en 20% del saldo o menos, por sucursal y en
 * global, en las mismas fechas de siembra que la prueba «los libros sembrados
 * cuadran con finanzas». Los días se miden en sus dos momentos: solo con las
 * pólizas sembradas, y con ellas más las que se generan del mes en curso. Las
 * cuentas por cobrar incluyen las rentas que emite la primera corrida de la
 * tarea de inmuebles (sub-plan 12, decisión 4) y las mensualidades de oficina
 * de la tarea de espacios (sub-plan 12b): no se siembran, pero una demo nueva
 * las trae al abrir.
 */

const FECHAS: readonly FechaISO[] = [
  "2026-12-02",
  "2026-12-17",
  "2026-12-30",
  "2027-01-03",
];

const DIAS_MINIMOS = 40;
const DIAS_MAXIMOS = 65;
const VENCIDO_MAXIMO = 0.2;
/** Tope de filas de una colección (C1.6): las cuentas por cobrar tras la primera corrida. */
const MAXIMO_FILAS = 300;

/*
 * Huella de lo que la cartera sana no debe mover: las cuentas por pagar que no
 * son del Buzón SAT (las del Buzón las mueve el sub-plan 09), los pagos a
 * proveedores y los movimientos de egreso. Medida antes de corregir la cartera.
 */
const HUELLA_SIN_CAMBIO: Readonly<Record<FechaISO, number>> = {
  "2026-12-02": 1_344_854_657,
  "2026-12-17": 660_446_982,
  "2026-12-30": 3_277_656_509,
  "2027-01-03": 4_092_551_401,
};

const GLOBAL = "global";

for (const fecha of FECHAS) {
  describe(`cartera sana sembrada el ${fecha}`, () => {
    const catalogo = semillaCuentasContables(fecha);
    const sembradas = semillaPolizas(fecha);
    const cobrar = [
      ...semillaCuentasPorCobrar(fecha),
      ...primeraCorrida(contratosQueEmiten(semillaContratos(fecha), fecha), [], fecha),
      ...primeraCorrida(
        contratosVigentesDeOficina(semillaContratosDeOficina(fecha), fecha).map(
          comoFacturable,
        ),
        [],
        fecha,
      ),
    ];
    const pagar = semillaCuentasPorPagar(fecha);
    const pagos = semillaPagos(fecha);
    const deSucursal =
      (sucursalId: string) =>
      <T extends { sucursalId: string }>(filas: readonly T[]): T[] =>
        sucursalId === GLOBAL
          ? [...filas]
          : filas.filter((fila) => fila.sucursalId === sucursalId);

    const generadas = IDS_SUCURSALES_DEMO.flatMap((sucursalId) => {
      const propias = deSucursal(sucursalId);
      return polizasPorGenerar(
        propias(cobrar),
        propias(pagar),
        propias(pagos),
        semillaCategorias(fecha),
        catalogo,
        sembradas,
        mesDe(fecha),
      ).polizas.map((poliza, indice): Poliza => ({
        ...poliza,
        id: `gen-${sucursalId}-${indice}`,
        folio: `G-${indice}`,
        estado: "APLICADA",
        origen: "AUTOMATICA",
        creadoEn: `${poliza.fecha}T12:00:00`,
        actualizadoEn: `${poliza.fecha}T12:00:00`,
      }));
    });

    for (const sucursalId of [...IDS_SUCURSALES_DEMO, GLOBAL]) {
      const propias = deSucursal(sucursalId);

      it(`${sucursalId}: los días de cobro quedan entre ${DIAS_MINIMOS} y ${DIAS_MAXIMOS}`, () => {
        for (const polizas of [
          propias(sembradas),
          [...propias(sembradas), ...propias(generadas)],
        ]) {
          const { diasCuentasPorCobrar } = reporteEjecutivo(
            polizas,
            catalogo,
            mesDe(fecha),
          ).indicadores;
          expect(diasCuentasPorCobrar).toBeGreaterThanOrEqual(DIAS_MINIMOS);
          expect(diasCuentasPorCobrar).toBeLessThanOrEqual(DIAS_MAXIMOS);
        }
      });

      it(`${sucursalId}: el saldo vencido es de 20% o menos del saldo`, () => {
        const { saldo, vencido } = kpisCartera(propias(cobrar), fecha);
        expect(saldo).toBeGreaterThan(0);
        expect(vencido / saldo).toBeLessThanOrEqual(VENCIDO_MAXIMO);
      });
    }

    it(`las cuentas por cobrar con las rentas y mensualidades de la primera corrida caben en ${MAXIMO_FILAS} filas`, () => {
      expect(cobrar.length).toBeLessThanOrEqual(MAXIMO_FILAS);
    });

    it("las cuentas por pagar fuera del Buzón SAT, los pagos a proveedores y los egresos no cambian", () => {
      const huella = semillaDeTexto(
        JSON.stringify([
          pagar.filter((cuenta) => cuenta.origen !== "BUZON_SAT"),
          pagos.filter((pago) => pago.tipo === "PAGO"),
          semillaMovimientosBancarios(fecha).filter(
            (movimiento) => movimiento.tipo === "EGRESO",
          ),
        ]),
      );
      expect(huella).toBe(HUELLA_SIN_CAMBIO[fecha]);
    });
  });
}
