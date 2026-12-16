import { beforeEach, describe, expect, it } from "vitest";

import { repoClientes } from "@/modulos/catalogos";
import { conContextoDatos } from "@/nucleo/datos/contexto";
import { prepararDatosDePrueba } from "@/nucleo/datos/pruebas";

import { clabeVirtual } from "../dominio/clabe";
import { repoCuentasBancarias, repoMovimientosBancarios } from "./repositorios";
import { repoCierresDiarios } from "./repositorios-cierres";
import { anularPago, crearCuentaPorCobrar, registrarPago } from "./servicios";
import { cerrarDia, integrarCierre, reabrirCierre } from "./servicios-cierres";
import {
  aplicarDeposito,
  identificarDeposito,
  registrarDeposito,
} from "./servicios-pagos";

const HOY = "2026-12-07";
const ASESOR = "usr-003";
const OTRO = "usr-001";

beforeEach(() => {
  prepararDatosDePrueba({ usuarioId: ASESOR });
});

/** Una cuenta nueva de un cliente nuevo y un cobro del asesor hoy en efectivo. */
async function cobroDeHoy(monto = 1_000) {
  const cliente = await repoClientes.crear({
    nombre: "Cliente del Cierre",
    rfc: "CDC010101AB1",
    tipoPersona: "MORAL",
    diasCredito: 30,
    activo: true,
  });
  const cuenta = await crearCuentaPorCobrar({
    clienteId: cliente.id,
    folio: "CIE-1",
    descripcion: "Venta de mostrador",
    fechaEmision: "2026-12-01",
    fechaVencimiento: "2026-12-20",
    subtotal: 5_000,
    iva: 0,
    origen: "MANUAL",
  });
  const pago = await registrarPago({
    tipo: "COBRO",
    cuentaId: cuenta.id,
    monto,
    fecha: HOY,
    metodo: "EFECTIVO",
  });
  return { cliente, cuenta, pago };
}

describe("cierre diario", () => {
  it("con el día cerrado no se anula ni se registra un cobro del asesor; al reabrirlo sí", async () => {
    const { cuenta, pago } = await cobroDeHoy();
    const cierre = await cerrarDia({ fecha: HOY, efectivoEntregado: 950 });
    expect(cierre.esperado.EFECTIVO).toBe(1_000);
    expect(cierre.diferencia).toBe(-50);
    await expect(anularPago(pago.id)).rejects.toThrow(
      "ya está cerrado; reabre el cierre",
    );
    await expect(
      registrarPago({
        tipo: "COBRO",
        cuentaId: cuenta.id,
        monto: 10,
        fecha: HOY,
        metodo: "EFECTIVO",
      }),
    ).rejects.toThrow("ya está cerrado");
    await expect(cerrarDia({ fecha: HOY, efectivoEntregado: 950 })).rejects.toThrow(
      "ya está cerrado",
    );

    await conContextoDatos({ usuarioId: OTRO }, () => reabrirCierre(cierre.id));
    await anularPago(pago.id);
  });

  it("el asesor no puede reabrir su propio cierre pero otro usuario sí", async () => {
    await cobroDeHoy();
    const cierre = await cerrarDia({ fecha: HOY, efectivoEntregado: 1_000 });
    await expect(reabrirCierre(cierre.id)).rejects.toThrow("otra persona");
    await conContextoDatos({ usuarioId: OTRO }, () => reabrirCierre(cierre.id));
    expect(await repoCierresDiarios.obtener(cierre.id)).toBeUndefined();
  });

  it("integrar crea un movimiento de ingreso por el efectivo y deja el cierre depositado", async () => {
    await cobroDeHoy();
    const cierre = await cerrarDia({ fecha: HOY, efectivoEntregado: 980 });
    const banco = (await repoCuentasBancarias.listar()).find((b) => b.moneda === "MXN");
    if (!banco) throw new Error("La semilla no trae un banco en pesos en la matriz.");
    const depositado = await conContextoDatos({ usuarioId: OTRO }, () =>
      integrarCierre(cierre.id, banco.id),
    );
    expect(depositado.estado).toBe("DEPOSITADO");
    if (depositado.estado !== "DEPOSITADO") return;
    const movimiento = await repoMovimientosBancarios.obtener(depositado.movimientoId);
    expect(movimiento).toMatchObject({
      tipo: "INGRESO",
      monto: 980,
      cuentaBancariaId: banco.id,
    });
    await expect(
      conContextoDatos({ usuarioId: OTRO }, () => reabrirCierre(cierre.id)),
    ).rejects.toThrow("depositado");
  });

  it("con el día del asesor cerrado, aplicar o identificar un depósito sigue funcionando", async () => {
    const { cliente, cuenta } = await cobroDeHoy();
    await cerrarDia({ fecha: HOY, efectivoEntregado: 1_000 });
    const banco = (await repoCuentasBancarias.listar()).find((b) => b.moneda === "MXN");
    if (!banco) throw new Error("La semilla no trae un banco en pesos en la matriz.");
    const recibido = await registrarDeposito({
      cuentaBancariaId: banco.id,
      monto: 500,
      ordenante: "ALGUIEN",
      origen: "SPEI_STP",
      clabe: clabeVirtual(97_000),
    });
    expect((await aplicarDeposito(recibido.id)).estado).toBe("SIN_IDENTIFICAR");
    const identificado = await identificarDeposito(recibido.id, cliente.id);
    expect(identificado.estado).toBe("APLICADO");
    expect(identificado.aplicaciones[0].cuentaId).toBe(cuenta.id);
  });

  it("no se cierra un día sin cobros", async () => {
    await expect(
      conContextoDatos({ usuarioId: OTRO }, () =>
        cerrarDia({ fecha: HOY, efectivoEntregado: 0 }),
      ),
    ).rejects.toThrow("no hay cobros");
  });
});
