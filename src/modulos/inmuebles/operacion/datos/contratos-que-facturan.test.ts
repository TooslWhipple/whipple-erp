import { describe, expect, it } from "vitest";

import { semillaCuentasPorCobrar } from "@/modulos/finanzas";
import type { FechaISO } from "@/nucleo/tipos";

import { semillaContratos } from "../../datos/semillas";
import { esRecargo, primeraCorrida } from "../dominio/rentas";
import {
  CONTRATOS_QUE_FACTURAN,
  contratoFactura,
  contratosQueEmiten,
} from "./contratos-que-facturan";

/*
 * La lista de contratos que facturan (decisión 5) se midió en las fechas de
 * siembra de la cartera sana y en la de los servicios de rentas: aquí se fija
 * que siga siendo válida en todas.
 */
const FECHAS_DE_CARTERA: readonly FechaISO[] = [
  "2026-12-02",
  "2026-12-17",
  "2026-12-30",
  "2027-01-03",
];
const FECHA_DE_SERVICIOS: FechaISO = "2026-12-07";
const FECHAS = [...FECHAS_DE_CARTERA, FECHA_DE_SERVICIOS];

const LISTADOS = Object.values(CONTRATOS_QUE_FACTURAN).flat();

describe("contratoFactura", () => {
  it("solo responde verdadero a un contrato listado en su propia sucursal", () => {
    const [sucursalId, [id]] = Object.entries(CONTRATOS_QUE_FACTURAN)[0];
    expect(contratoFactura({ id, sucursalId })).toBe(true);
    expect(contratoFactura({ id, sucursalId: "suc-otra" })).toBe(false);
    expect(contratoFactura({ id: "ctr-9999", sucursalId })).toBe(false);
  });
});

for (const fecha of FECHAS) {
  describe(`contratos que facturan sembrados el ${fecha}`, () => {
    const contratos = semillaContratos(fecha);
    const emiten = contratosQueEmiten(contratos, fecha);
    const corrida = primeraCorrida(emiten, [], fecha);

    it("cada id listado existe, está vigente y es de la sucursal en que está listado", () => {
      for (const [sucursalId, ids] of Object.entries(CONTRATOS_QUE_FACTURAN)) {
        for (const id of ids) {
          const contrato = contratos.find((c) => c.id === id);
          expect(contrato, id).toBeDefined();
          expect(contrato?.estado).toBe("VIGENTE");
          expect(contrato?.sucursalId).toBe(sucursalId);
          expect(contrato && contrato.fin >= fecha).toBe(true);
        }
      }
      expect(emiten).toHaveLength(LISTADOS.length);
    });

    it("cada sucursal con lista emite al menos una renta y ningún recargo", () => {
      for (const sucursalId of Object.keys(CONTRATOS_QUE_FACTURAN)) {
        const propias = corrida.filter((cuenta) => cuenta.sucursalId === sucursalId);
        expect(propias.filter((cuenta) => !esRecargo(cuenta)).length).toBeGreaterThan(0);
      }
      expect(corrida.filter(esRecargo)).toEqual([]);
    });

    it("el primer cliente por id con un contrato listado (el del portal) emite renta", () => {
      const [titular] = contratos
        .filter(contratoFactura)
        .map((contrato) => contrato.clienteId)
        .sort();
      expect(corrida.some((cuenta) => cuenta.clienteId === titular)).toBe(true);
    });

    it("las cuentas sembradas más las emitidas quedan en 300 o menos", () => {
      expect(semillaCuentasPorCobrar(fecha).length + corrida.length).toBeLessThanOrEqual(
        300,
      );
    });
  });
}
