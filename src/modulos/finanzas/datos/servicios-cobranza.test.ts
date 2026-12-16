import { beforeEach, describe, expect, it } from "vitest";

import { repoClientes } from "@/modulos/catalogos";
import { conContextoDatos } from "@/nucleo/datos/contexto";
import { prepararDatosDePrueba } from "@/nucleo/datos/pruebas";

import type { CuentaPorCobrar } from "../dominio/tipos";
import { repoCuentasBancarias, repoCuentasPorCobrar, repoPagos } from "./repositorios";
import { repoTickets } from "./repositorios-cobranza";
import { crearCuentaPorCobrar } from "./servicios";
import { cerrarDia } from "./servicios-cierres";
import { registrarCobroConTicket, reimprimirTicket } from "./servicios-cobranza";

beforeEach(() => {
  prepararDatosDePrueba();
});

async function cuentaDeMil(): Promise<CuentaPorCobrar> {
  const cliente = await repoClientes.crear({
    nombre: "Cliente de Mostrador",
    rfc: "CDM010101AB1",
    tipoPersona: "MORAL",
    diasCredito: 30,
    activo: true,
  });
  const existentes = (await repoCuentasPorCobrar.listarTodas()).length;
  return crearCuentaPorCobrar({
    clienteId: cliente.id,
    folio: `MOS-${existentes}`,
    descripcion: "Venta de mostrador",
    fechaEmision: "2026-12-01",
    fechaVencimiento: "2026-12-30",
    subtotal: 1_000,
    iva: 0,
    origen: "MANUAL",
  });
}

async function banco() {
  const encontrado = (await repoCuentasBancarias.listar()).find(
    (b) => b.moneda === "MXN",
  );
  if (!encontrado) throw new Error("La semilla no trae un banco en pesos en la matriz.");
  return encontrado;
}

describe("registrarCobroConTicket", () => {
  it("un cheque de 400 sobre 1 000 deja saldo 600 y un ticket TK con su pago y referencia; reimprimir no cambia el folio", async () => {
    const cuenta = await cuentaDeMil();
    const { pago, ticket } = await registrarCobroConTicket({
      cuentaId: cuenta.id,
      forma: "CHEQUE",
      monto: 400,
      datos: {
        bancoEmisor: "Banorte",
        numeroCheque: "0042",
        cuentaBancariaId: (await banco()).id,
      },
    });
    expect((await repoCuentasPorCobrar.obtener(cuenta.id))?.saldo).toBe(600);
    expect(pago.metodo).toBe("CHEQUE");
    expect(ticket.folio).toMatch(/^TK-2026-\d{4}$/);
    expect(ticket.pagoId).toBe(pago.id);
    expect(ticket.referencia).toBe("Cheque 0042 de Banorte");
    const reimpreso = await reimprimirTicket(ticket.id);
    expect(reimpreso.folio).toBe(ticket.folio);
    expect(reimpreso.impresiones).toBe(2);
  });

  it("dos tickets del mismo año van consecutivos y el año nuevo reinicia", async () => {
    const cuenta = await cuentaDeMil();
    const efectivo = { cuentaId: cuenta.id, forma: "EFECTIVO" as const, monto: 100 };
    const primero = await registrarCobroConTicket({
      ...efectivo,
      datos: { montoRecibido: 200 },
    });
    const segundo = await registrarCobroConTicket({
      ...efectivo,
      datos: { montoRecibido: 100 },
    });
    expect(Number(segundo.ticket.folio.slice(-4))).toBe(
      Number(primero.ticket.folio.slice(-4)) + 1,
    );
    expect(primero.ticket.cambio).toBe(100);
    const enero = await conContextoDatos({ hoy: "2027-01-02" }, () =>
      registrarCobroConTicket({
        ...efectivo,
        fecha: "2027-01-02",
        datos: { montoRecibido: 100 },
      }),
    );
    expect(enero.ticket.folio).toBe("TK-2027-0001");
  });

  it("un cobro inválido no deja ni pago ni ticket", async () => {
    const cuenta = await cuentaDeMil();
    const pagos = (await repoPagos.listarTodas()).length;
    const tickets = (await repoTickets.listarTodas()).length;
    await expect(
      registrarCobroConTicket({
        cuentaId: cuenta.id,
        forma: "EFECTIVO",
        monto: 500,
        datos: { montoRecibido: 300 },
      }),
    ).rejects.toThrow("no cubre");
    await expect(
      registrarCobroConTicket({
        cuentaId: cuenta.id,
        forma: "TARJETA",
        monto: 1_500,
        datos: { ultimosCuatro: "1234", autorizacion: "A1" },
      }),
    ).rejects.toThrow("saldo");
    expect(await repoPagos.listarTodas()).toHaveLength(pagos);
    expect(await repoTickets.listarTodas()).toHaveLength(tickets);
  });

  it("con el día del asesor cerrado el cobro se rechaza por el candado", async () => {
    const cuenta = await cuentaDeMil();
    await registrarCobroConTicket({
      cuentaId: cuenta.id,
      forma: "EFECTIVO",
      monto: 100,
      datos: { montoRecibido: 100 },
    });
    await cerrarDia({ fecha: "2026-12-07", efectivoEntregado: 100 });
    await expect(
      registrarCobroConTicket({
        cuentaId: cuenta.id,
        forma: "EFECTIVO",
        monto: 100,
        datos: { montoRecibido: 100 },
      }),
    ).rejects.toThrow("ya está cerrado");
  });
});
