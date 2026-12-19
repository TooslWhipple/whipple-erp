import { describe, expect, it } from "vitest";

import type { CierreDiario } from "./dominio/cierres";
import type { DepositoBancario } from "./dominio/conciliacion";
import type { Pago } from "./dominio/tipos";
import {
  alertasCierresPendientes,
  alertasDepositosSinIdentificar,
} from "./alertas-pagos";

const HOY = "2026-12-15";

function deposito(id: string, extra: Partial<DepositoBancario>): DepositoBancario {
  return {
    id,
    sucursalId: "suc-002",
    cuentaBancariaId: "cb-0003",
    origen: "SPEI_STP",
    fechaOperacion: "2026-12-10",
    recibidoEn: "2026-12-10T10:00:00",
    monto: 2_500,
    ordenante: "ALGUIEN",
    claveRastreo: "STP2026121000000001",
    estado: "SIN_IDENTIFICAR",
    aplicaciones: [],
    excedente: 0,
    creadoEn: "2026-12-10T10:00:00",
    actualizadoEn: "2026-12-10T10:00:00",
    ...extra,
  };
}

describe("alertasDepositosSinIdentificar", () => {
  it("un depósito sin identificar de hace 5 días da una alerta URGENTE con su ruta y permiso", () => {
    const [alerta, ...resto] = alertasDepositosSinIdentificar(
      [deposito("dep-0001", {})],
      HOY,
    );
    expect(resto).toHaveLength(0);
    expect(alerta).toMatchObject({
      id: "finanzas.deposito-sin-identificar:dep-0001",
      regla: "finanzas.deposito-sin-identificar",
      modulo: "finanzas",
      severidad: "URGENTE",
      ruta: "/finanzas/conciliacion?id=dep-0001",
      permiso: "finanzas.conciliacion.ver",
      sucursalId: "suc-002",
      fecha: "2026-12-10",
    });
  });

  it("uno aplicado y uno de hace un día no dan alerta; uno de hace 3, ATENCION", () => {
    const alertas = alertasDepositosSinIdentificar(
      [
        deposito("dep-0001", { estado: "APLICADO" }),
        deposito("dep-0002", { fechaOperacion: "2026-12-14" }),
        deposito("dep-0003", { fechaOperacion: "2026-12-12" }),
      ],
      HOY,
    );
    expect(alertas.map((alerta) => [alerta.id, alerta.severidad])).toEqual([
      ["finanzas.deposito-sin-identificar:dep-0003", "ATENCION"],
    ]);
  });
});

function cobro(fecha: string): Pago {
  return {
    id: `pag-${fecha}`,
    sucursalId: "suc-001",
    tipo: "COBRO",
    cuentaId: "cxc-0001",
    monto: 500,
    fecha,
    metodo: "EFECTIVO",
    registradoPor: "usr-003",
    creadoEn: `${fecha}T12:00:00`,
    actualizadoEn: `${fecha}T12:00:00`,
  };
}

const CIERRE_DEL_13: CierreDiario = {
  id: "cie-0001",
  sucursalId: "suc-001",
  asesorId: "usr-003",
  fecha: "2026-12-13",
  esperado: { TRANSFERENCIA: 0, CHEQUE: 0, EFECTIVO: 500, TARJETA: 0, OTRO: 0 },
  efectivoEntregado: 500,
  diferencia: 0,
  estado: "CERRADO",
  cerradoPor: "usr-003",
  cerradoEn: "2026-12-13T19:00:00",
  creadoEn: "2026-12-13T19:00:00",
  actualizadoEn: "2026-12-13T19:00:00",
};

describe("alertasCierresPendientes", () => {
  it("un día con cobros sin cierre da ATENCION; uno cerrado o de hace 10 días, no", () => {
    const alertas = alertasCierresPendientes(
      [cobro("2026-12-14"), cobro("2026-12-13"), cobro("2026-12-05")],
      [CIERRE_DEL_13],
      HOY,
      new Map([["usr-003", "Rosa Elena Garza"]]),
    );
    expect(alertas).toHaveLength(1);
    expect(alertas[0]).toMatchObject({
      regla: "finanzas.cierre-pendiente",
      severidad: "ATENCION",
      permiso: "finanzas.cierres.ver",
      fecha: "2026-12-14",
      ruta: "/finanzas/cierre-diario?fecha=2026-12-14",
    });
    expect(alertas[0].detalle).toContain("Rosa Elena Garza");
  });
});
