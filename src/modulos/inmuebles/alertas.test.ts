import { describe, expect, it } from "vitest";

import { alertasCambiosPendientes, alertasContratosPorVencer } from "./alertas";
import { crearCambio, crearContrato, crearLocal, crearPlaza } from "./dominio/fixtures";

const HOY = "2026-12-13";

const plaza = crearPlaza({ sucursalId: "suc-002" });

describe("alertas de contratos por vencer", () => {
  it("a 20 días y ya vencido sale URGENTE, a 60 ATENCION y a 200 no sale", () => {
    const locales = ["a", "b", "c", "d"].map((id) =>
      crearLocal({ id: `loc-${id}`, codigo: id.toUpperCase(), estatus: "OCUPADO" }),
    );
    const contratos = [
      crearContrato({ id: "ctr-a", localId: "loc-a", fin: "2027-01-02" }),
      crearContrato({ id: "ctr-b", localId: "loc-b", fin: "2026-12-01" }),
      crearContrato({ id: "ctr-c", localId: "loc-c", fin: "2027-02-11" }),
      crearContrato({ id: "ctr-d", localId: "loc-d", fin: "2027-07-01" }),
    ];
    const alertas = alertasContratosPorVencer(contratos, locales, [plaza], HOY);
    expect(alertas.map((a) => [a.id, a.severidad])).toEqual([
      ["inmuebles.contrato-por-vencer:ctr-a", "URGENTE"],
      ["inmuebles.contrato-por-vencer:ctr-b", "URGENTE"],
      ["inmuebles.contrato-por-vencer:ctr-c", "ATENCION"],
    ]);
    expect(alertas[0]).toMatchObject({
      ruta: "/inmuebles/plazas/plz-1?local=loc-a",
      permiso: "inmuebles.plazas.ver",
      sucursalId: "suc-002",
      fecha: "2027-01-02",
      modulo: "inmuebles",
    });
    expect(alertas[1].titulo).toMatch(/venció hace 12 días/);
  });

  it("un contrato con su renovación en firma no sale", () => {
    const local = crearLocal({ estatus: "OCUPADO" });
    const contratos = [
      crearContrato({ fin: "2027-01-02" }),
      crearContrato({
        id: "ctr-2",
        estado: "EN_FIRMA",
        inicio: "2027-01-03",
        fin: "2030-01-02",
      }),
    ];
    expect(alertasContratosPorVencer(contratos, [local], [plaza], HOY)).toEqual([]);
  });
});

describe("alertas de cambios de precio pendientes", () => {
  it("una por plaza con cambios por aprobar, con su conteo", () => {
    const otra = crearPlaza({ id: "plz-2", nombre: "Otra" });
    const locales = [
      crearLocal({ id: "loc-a" }),
      crearLocal({ id: "loc-b" }),
      crearLocal({ id: "loc-c", plazaId: "plz-2" }),
    ];
    const cambios = [
      crearCambio({ id: "cdp-a", localId: "loc-a" }),
      crearCambio({ id: "cdp-b", localId: "loc-b" }),
      crearCambio({ id: "cdp-c", localId: "loc-c", estado: "APROBADO" }),
    ];
    const alertas = alertasCambiosPendientes(cambios, locales, [plaza, otra]);
    expect(alertas).toHaveLength(1);
    expect(alertas[0]).toMatchObject({
      id: "inmuebles.cambio-de-precio-pendiente:plz-1",
      severidad: "ATENCION",
      ruta: "/inmuebles/precios",
      permiso: "inmuebles.precios.aprobar",
      sucursalId: "suc-002",
      fecha: "2026-01-01",
    });
    expect(alertas[0].titulo).toMatch(/^2 cambios de precio/);
  });
});
