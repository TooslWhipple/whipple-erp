import { beforeEach, describe, expect, it } from "vitest";

import { prepararDatosDePrueba } from "@/nucleo/datos/pruebas";

import { repoCuentasPorCobrar, repoPagos } from "./repositorios";
import { repoHojasRecuperacion } from "./repositorios-hojas";
import { cancelarHoja, crearHoja, programarHoja, recuperarHoja } from "./servicios-hojas";

const HOY = "2026-12-07";

async function cuentaVencida(): Promise<string> {
  const cuenta = await repoCuentasPorCobrar.crear({
    folio: "REC-1",
    descripcion: "Venta vencida",
    fechaEmision: "2026-10-01",
    fechaVencimiento: "2026-11-01",
    subtotal: 1_000,
    iva: 0,
    total: 1_000,
    pagado: 0,
    saldo: 1_000,
    moneda: "MXN",
    cancelada: false,
    origen: "MANUAL",
    clienteId: "cli-0001",
  });
  return cuenta.id;
}

const SALDO = { tipo: "SALDO" as const, origen: "COBRANZA" as const, concepto: "" };

describe("servicios de hojas de recuperación", () => {
  beforeEach(() => prepararDatosDePrueba());

  it("crear, programar y recuperar 400 en efectivo deja la cuenta en 600", async () => {
    const cuentaId = await cuentaVencida();
    const hoja = await crearHoja({ ...SALDO, cuentaId });
    expect(hoja).toMatchObject({ estado: "PENDIENTE", monto: 1_000 });
    expect(hoja.folio).toMatch(/^HR-2026-\d{4}$/);
    await programarHoja(hoja.id, HOY, "Héctor Salinas");
    const recuperada = await recuperarHoja(hoja.id, { monto: 400, metodo: "EFECTIVO" });
    expect(recuperada).toMatchObject({ estado: "RECUPERADA", montoRecuperado: 400 });
    const pago = await repoPagos.obtener(recuperada.pagoId ?? "");
    expect(pago).toMatchObject({ tipo: "COBRO", monto: 400, cuentaId });
    expect((await repoCuentasPorCobrar.obtener(cuentaId))?.saldo).toBe(600);
  });

  it("sobre una cuenta con una hoja pendiente no se crea otra", async () => {
    const cuentaId = await cuentaVencida();
    await crearHoja({ ...SALDO, cuentaId });
    await expect(crearHoja({ ...SALDO, cuentaId })).rejects.toThrow("no es recuperable");
  });

  it("cancelar sin motivo falla", async () => {
    const hoja = await crearHoja({ ...SALDO, cuentaId: await cuentaVencida() });
    await expect(cancelarHoja(hoja.id, " ")).rejects.toThrow("motivo");
    expect((await cancelarHoja(hoja.id, "El cliente pagó en caja")).estado).toBe(
      "CANCELADA",
    );
  });

  it("si el cobro es mayor al saldo, la hoja sigue programada", async () => {
    const hoja = await crearHoja({ ...SALDO, cuentaId: await cuentaVencida() });
    await programarHoja(hoja.id, HOY, "Mariana Cantú");
    await expect(
      recuperarHoja(hoja.id, { monto: 1_500, metodo: "EFECTIVO" }),
    ).rejects.toThrow("saldo");
    expect((await repoHojasRecuperacion.obtener(hoja.id))?.estado).toBe("PROGRAMADA");
    const [despues] = (await repoPagos.listarTodas()).filter((p) =>
      p.notas?.includes(hoja.folio),
    );
    expect(despues).toBeUndefined();
  });

  it("recuperar mercancía pide la condición y no cobra", async () => {
    const hoja = await crearHoja({
      tipo: "MERCANCIA",
      origen: "ATENCION_AL_CLIENTE",
      cuentaId: await cuentaVencida(),
      concepto: "Rotomartillo",
      monto: 800,
    });
    await expect(recuperarHoja(hoja.id, {})).rejects.toThrow("condición");
    expect((await recuperarHoja(hoja.id, { condicion: "DANADA" })).condicion).toBe(
      "DANADA",
    );
  });
});
